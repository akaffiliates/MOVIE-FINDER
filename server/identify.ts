import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import type {
  AlternativeMatch,
  ClipPreviewMeta,
  FramePayload,
  IdentificationResult,
  IdentifyRequest,
  MediaCategory,
  SceneAnswer,
  SourceCitation,
  StreamingOption,
} from '../src/types.ts';
import { extractClipMetadata, validateExternalUrl } from './clipMeta.ts';

const GEMINI_MODEL = 'gemini-helium';
const ALLOWED_FRAME_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_FRAMES = 6;
const MAX_FRAME_BASE64_LENGTH = 4.5 * 1024 * 1024;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    const err = new Error(
      'GEMINI_API_KEY is not configured. Please check your key in Settings > Secrets.'
    );
    (err as Error & { status?: number }).status = 500;
    throw err;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function extractUrlCitations(steps: unknown): SourceCitation[] {
  const seen = new Set<string>();
  const citations: SourceCitation[] = [];
  if (!Array.isArray(steps)) return citations;

  for (const step of steps) {
    if (!step || typeof step !== 'object') continue;
    const s = step as {
      type?: string;
      content?: Array<{
        type?: string;
        annotations?: Array<{ type?: string; url?: string; title?: string }>;
      }>;
    };
    if (s.type !== 'model_output' || !Array.isArray(s.content)) continue;
    for (const block of s.content) {
      if (block?.type !== 'text' || !Array.isArray(block.annotations)) continue;
      for (const ann of block.annotations) {
        if (ann?.type === 'url_citation' && typeof ann.url === 'string' && isSafeHttpUrl(ann.url)) {
          if (!seen.has(ann.url)) {
            seen.add(ann.url);
            let title = typeof ann.title === 'string' && ann.title.trim() ? ann.title.trim() : '';
            if (!title) {
              try {
                title = new URL(ann.url).hostname.replace(/^www\./, '');
              } catch {
                title = 'Web source';
              }
            }
            citations.push({ title, url: ann.url });
          }
        }
      }
    }
  }
  return citations.slice(0, 8);
}

function sanitizeFrames(rawFrames: unknown): FramePayload[] {
  if (!Array.isArray(rawFrames)) return [];
  const valid: FramePayload[] = [];
  for (const item of rawFrames) {
    if (valid.length >= MAX_FRAMES) break;
    if (!item || typeof item !== 'object') continue;
    const f = item as { mimeType?: unknown; data?: unknown };
    if (typeof f.mimeType !== 'string' || typeof f.data !== 'string') continue;
    const mime = f.mimeType.toLowerCase() === 'image/jpg' ? 'image/jpeg' : f.mimeType.toLowerCase();
    if (!ALLOWED_FRAME_MIME_TYPES.has(mime)) continue;
    const stripped = f.data.replace(/^data:image\/[a-zA-Z+]+;base64,/, '').trim();
    if (!stripped || stripped.length > MAX_FRAME_BASE64_LENGTH) continue;
    valid.push({ mimeType: mime, data: stripped });
  }
  return valid;
}

const IDENTIFICATION_SCHEMA = {
  type: 'object',
  properties: {
    verdict: {
      type: 'string',
      enum: ['exact', 'strong', 'likely', 'needs_clues'],
    },
    confidence: {
      type: 'integer',
      description: 'Confidence percentage from 0 to 100.',
    },
    title: { type: 'string' },
    originalTitle: { type: 'string' },
    mediaType: {
      type: 'string',
      enum: ['Movie', 'TV Series', 'Anime', 'K-Drama', 'Documentary', 'Short Film', 'Web Series', 'Unknown'],
    },
    year: { type: 'string' },
    runtimeOrEpisodes: { type: 'string' },
    seasonEpisode: { type: 'string' },
    sceneTimestamp: { type: 'string' },
    sceneTitle: { type: 'string' },
    sceneExplanation: { type: 'string' },
    synopsis: { type: 'string' },
    directorOrCreator: { type: 'string' },
    cast: { type: 'array', items: { type: 'string' } },
    genres: { type: 'array', items: { type: 'string' } },
    language: { type: 'string' },
    country: { type: 'string' },
    rating: { type: 'string' },
    soundtrackNote: { type: 'string' },
    accessWarning: { type: 'string' },
    whereToWatch: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          platform: { type: 'string' },
          availability: { type: 'string', enum: ['Stream', 'Rent', 'Buy', 'Free', 'Unknown'] },
          note: { type: 'string' },
        },
        required: ['platform', 'availability'],
      },
    },
    alternatives: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          year: { type: 'string' },
          mediaType: {
            type: 'string',
            enum: ['Movie', 'TV Series', 'Anime', 'K-Drama', 'Documentary', 'Short Film', 'Web Series', 'Unknown'],
          },
          confidence: { type: 'integer' },
          reason: { type: 'string' },
        },
        required: ['title', 'year', 'mediaType', 'confidence', 'reason'],
      },
    },
    followUpSuggestions: {
      type: 'array',
      items: { type: 'string' },
    },
  },
  required: [
    'verdict',
    'confidence',
    'title',
    'mediaType',
    'year',
    'sceneExplanation',
    'synopsis',
    'cast',
    'genres',
    'whereToWatch',
    'alternatives',
    'followUpSuggestions',
  ],
};

function mapUpstreamError(err: unknown): { status: number; message: string } {
  const anyErr = err as { status?: number; code?: number; message?: string };
  const rawMsg = typeof anyErr?.message === 'string' ? anyErr.message : 'Identification failed.';
  const status = typeof anyErr?.status === 'number' ? anyErr.status : 500;

  if (rawMsg.includes('API_KEY_INVALID') || rawMsg.includes('PERMISSION_DENIED') || status === 403) {
    return {
      status: 403,
      message: 'Unable to authenticate with the Gemini API. Please check your key in Settings > Secrets.',
    };
  }
  if (rawMsg.includes('RESOURCE_EXHAUSTED') || status === 429) {
    return {
      status: 429,
      message: 'Gemini API rate limit reached. Please wait a moment and try again.',
    };
  }
  if (status === 400 || status === 422) {
    return { status: 400, message: rawMsg };
  }
  return { status: 500, message: rawMsg };
}

export async function runMovieIdentification(req: IdentifyRequest): Promise<IdentificationResult> {
  const ai = getAiClient();
  const mode = req.mode || 'url';
  const region = typeof req.region === 'string' && req.region.trim() ? req.region.trim().slice(0, 60) : 'Global';
  const hint = typeof req.hint === 'string' ? req.hint.trim().slice(0, 600) : '';
  const description = typeof req.description === 'string' ? req.description.trim().slice(0, 1500) : '';
  const refinement = typeof req.refinement === 'string' ? req.refinement.trim().slice(0, 600) : '';
  const previousTitle = typeof req.previousTitle === 'string' ? req.previousTitle.trim().slice(0, 160) : '';

  const userFrames = sanitizeFrames(req.frames);
  let clipMeta: ClipPreviewMeta | null = null;
  let allFrames: FramePayload[] = [...userFrames];
  let validatedUrl: string | undefined;

  if (req.url && req.url.trim()) {
    const parsed = validateExternalUrl(req.url);
    if (!parsed) {
      const err = new Error('Please paste a valid public social media or video URL (https://...).');
      (err as Error & { status?: number }).status = 400;
      throw err;
    }
    validatedUrl = parsed.toString();
    const extracted = await extractClipMetadata(validatedUrl);
    clipMeta = extracted.meta;
    if (extracted.thumbnailFrame && allFrames.length < MAX_FRAMES) {
      allFrames = [extracted.thumbnailFrame, ...allFrames].slice(0, MAX_FRAMES);
    }
  }

  if (!validatedUrl && allFrames.length === 0 && !description && !hint && !refinement) {
    const err = new Error('Please provide a clip link, upload a video/screenshot, or describe the scene.');
    (err as Error & { status?: number }).status = 400;
    throw err;
  }

  // Build Pass 1 multimodal + grounded research prompt
  const contextLines: string[] = [];
  if (validatedUrl) {
    contextLines.push(`Social media clip URL: ${validatedUrl}`);
  }
  if (clipMeta) {
    contextLines.push(`Detected platform: ${clipMeta.platform}`);
    if (clipMeta.title) contextLines.push(`Clip title: ${clipMeta.title}`);
    if (clipMeta.author) contextLines.push(`Creator / channel: ${clipMeta.author}`);
    if (clipMeta.description) contextLines.push(`Extracted caption/text: ${clipMeta.description}`);
    if (clipMeta.accessNote) contextLines.push(`Metadata access note: ${clipMeta.accessNote}`);
  }
  if (description) {
    contextLines.push(`User scene description / dialogue: ${description}`);
  }
  if (hint) {
    contextLines.push(`Additional user hint / caption: ${hint}`);
  }
  if (previousTitle && refinement) {
    contextLines.push(
      `Previous guess was "${previousTitle}", which the user says is not quite right or wants refined. User correction: ${refinement}`
    );
  } else if (refinement) {
    contextLines.push(`User refinement: ${refinement}`);
  }
  if (allFrames.length > 0) {
    contextLines.push(
      `Attached visual frames (${allFrames.length}): analyze actors, faces, costumes, sets, lighting, color grading, subtitles, captions, watermarks, and on-screen text carefully.`
    );
  }
  contextLines.push(`User streaming region preference: ${region}`);

  const pass1System = `You are CineTrace, a world-class film, TV series, anime, K-drama, Bollywood, and regional cinema recognition specialist (like Shazam for movie clips).
Your mission is to identify the EXACT title, release year, season/episode (if episodic), and approximate scene timestamp behind the user's clip URL, frames, or scene description.
Rules:
1. Never fabricate or invent a title when you truly cannot access the clip content. If a URL is private/login-walled (like an Instagram Reel or TikTok without title, thumbnail, or user clues) and web search / url_context cannot reveal what is in that clip, clearly state that you need a screenshot, uploaded clip, or caption clue and mark the verdict as "needs_clues".
2. Ignore fan-edit overlays, vertical cropping, speed changes, or swapped TikTok/Reel background songs when matching the underlying visual movie/show.
3. Cover Hollywood, Bollywood, South Indian cinema (Tamil, Telugu, Malayalam, Kannada), Korean dramas, Japanese anime, European cinema, web series, and classics equally well.
4. Use Google Search to verify: exact release year, runtime or episode count, director/creator, lead cast, IMDb/Rotten Tomatoes rating, scene timing/context, and current streaming platforms in ${region}.
5. Include 2–3 runner-up alternative matches if there is any ambiguity.
6. Keep plot summaries completely spoiler-free for major twists.
7. Include 3 brief, helpful follow-up questions a viewer might ask about this scene (for example about the soundtrack, filming location, or next episode).`;

  const inputBlocks: Array<
    { type: 'image'; mime_type: string; data: string } | { type: 'text'; text: string }
  > = [];

  for (const frame of allFrames) {
    inputBlocks.push({
      type: 'image',
      mime_type: frame.mimeType,
      data: frame.data,
    });
  }

  inputBlocks.push({
    type: 'text',
    text: `Identify the movie, TV series, anime, or show from this clip submission and verify details with web search:\n\n${contextLines.join('\n')}\n\nProvide a thorough factual breakdown covering: exact verdict (exact/strong/likely/needs_clues), confidence %, title, original title, media type, year, runtime or episode info, season/episode if applicable, approximate scene timestamp (e.g. "01:14:20 – 01:15:50" or "S02 E05 · ~24:10" when verifiable, otherwise state "Scene timing approximate" with sequence position like "Act 2 climax"), scene title & explanation of how this clip matches, spoiler-free synopsis, director/creator, lead cast, genres, language, country, rating, soundtrack note (if relevant), streaming platforms in ${region}, 2–3 alternative matches, any access warning, and 3 follow-up questions.`,
  });

  const tools: Array<{ type: 'google_search' } | { type: 'url_context' }> = [{ type: 'google_search' }];
  if (validatedUrl) {
    tools.push({ type: 'url_context' });
  }

  const pass1 = await ai.interactions.create({
    model: GEMINI_MODEL,
    system_instruction: pass1System,
    input: inputBlocks,
    tools,
    store: false,
  });

  const researchReport = pass1.output_text?.trim() || '';
  const citations = extractUrlCitations(pass1.steps);

  if (!researchReport) {
    throw new Error('Could not generate an identification report. Please try again with a screenshot or description.');
  }

  // Pass 2: Format verified grounded report into strict structured JSON
  const pass2 = await ai.interactions.create({
    model: GEMINI_MODEL,
    system_instruction: `Extract the exact movie/show identification findings from the provided research report into the requested JSON schema. Stay strictly faithful to the report—do NOT invent facts or override a "needs_clues" verdict. Use empty strings for unavailable optional fields. Ensure confidence is an integer between 0 and 100.`,
    input: `Original request context:\n${contextLines.join('\n')}\n\nVerified research report:\n${researchReport}`,
    generation_config: { thinking_level: 'low' },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: IDENTIFICATION_SCHEMA,
    },
    store: false,
  });

  const jsonStr = pass2.output_text?.trim() || '{}';
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(jsonStr) as Record<string, unknown>;
  } catch {
    throw new Error('Received an unexpected response format. Please try again.');
  }

  const validVerdicts = new Set(['exact', 'strong', 'likely', 'needs_clues']);
  const rawVerdict = typeof parsed.verdict === 'string' ? parsed.verdict : 'needs_clues';
  const verdict = (validVerdicts.has(rawVerdict) ? rawVerdict : 'needs_clues') as IdentificationResult['verdict'];

  const validMediaTypes = new Set([
    'Movie',
    'TV Series',
    'Anime',
    'K-Drama',
    'Documentary',
    'Short Film',
    'Web Series',
    'Unknown',
  ]);
  const rawMediaType = typeof parsed.mediaType === 'string' ? parsed.mediaType : 'Unknown';
  const mediaType = (validMediaTypes.has(rawMediaType) ? rawMediaType : 'Unknown') as MediaCategory;

  const querySummary =
    clipMeta?.title ||
    (description ? description.slice(0, 90) : '') ||
    (validatedUrl ? `${clipMeta?.platform || 'Social'} clip link` : 'Uploaded clip frames');

  const analyzedFrames = allFrames
    .slice(0, 6)
    .map((f) => `data:${f.mimeType};base64,${f.data}`);

  const whereToWatch: StreamingOption[] = Array.isArray(parsed.whereToWatch)
    ? parsed.whereToWatch
        .filter((w): w is Record<string, unknown> => !!w && typeof w === 'object' && typeof w.platform === 'string')
        .slice(0, 6)
        .map((w) => ({
          platform: String(w.platform).trim(),
          availability: (['Stream', 'Rent', 'Buy', 'Free', 'Unknown'].includes(String(w.availability))
            ? String(w.availability)
            : 'Unknown') as StreamingOption['availability'],
          note: typeof w.note === 'string' && w.note.trim() ? w.note.trim() : undefined,
        }))
    : [];

  const alternatives: AlternativeMatch[] = Array.isArray(parsed.alternatives)
    ? parsed.alternatives
        .filter((a): a is Record<string, unknown> => !!a && typeof a === 'object' && typeof a.title === 'string')
        .slice(0, 4)
        .map((a) => ({
          title: String(a.title).trim(),
          year: typeof a.year === 'string' ? a.year.trim() : '',
          mediaType: (validMediaTypes.has(String(a.mediaType)) ? String(a.mediaType) : 'Unknown') as MediaCategory,
          confidence: Math.max(0, Math.min(100, Math.round(Number(a.confidence) || 0))),
          reason: typeof a.reason === 'string' ? a.reason.trim() : '',
        }))
    : [];

  const accessWarning =
    (typeof parsed.accessWarning === 'string' && parsed.accessWarning.trim()) ||
    (!clipMeta?.metadataAccessible && clipMeta?.accessNote ? clipMeta.accessNote : undefined);

  return {
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    inputMode: mode,
    sourceUrl: validatedUrl,
    platform: clipMeta?.platform,
    querySummary,
    region,
    verdict,
    confidence: Math.max(0, Math.min(100, Math.round(Number(parsed.confidence) || 0))),
    title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.trim() : 'Unconfirmed Title',
    originalTitle:
      typeof parsed.originalTitle === 'string' && parsed.originalTitle.trim()
        ? parsed.originalTitle.trim()
        : undefined,
    mediaType,
    year: typeof parsed.year === 'string' ? parsed.year.trim() : '',
    runtimeOrEpisodes:
      typeof parsed.runtimeOrEpisodes === 'string' && parsed.runtimeOrEpisodes.trim()
        ? parsed.runtimeOrEpisodes.trim()
        : undefined,
    seasonEpisode:
      typeof parsed.seasonEpisode === 'string' && parsed.seasonEpisode.trim()
        ? parsed.seasonEpisode.trim()
        : undefined,
    sceneTimestamp:
      typeof parsed.sceneTimestamp === 'string' && parsed.sceneTimestamp.trim()
        ? parsed.sceneTimestamp.trim()
        : undefined,
    sceneTitle:
      typeof parsed.sceneTitle === 'string' && parsed.sceneTitle.trim()
        ? parsed.sceneTitle.trim()
        : undefined,
    sceneExplanation:
      typeof parsed.sceneExplanation === 'string' ? parsed.sceneExplanation.trim() : '',
    synopsis: typeof parsed.synopsis === 'string' ? parsed.synopsis.trim() : '',
    directorOrCreator:
      typeof parsed.directorOrCreator === 'string' && parsed.directorOrCreator.trim()
        ? parsed.directorOrCreator.trim()
        : undefined,
    cast: Array.isArray(parsed.cast)
      ? parsed.cast.filter((c): c is string => typeof c === 'string' && c.trim().length > 0).slice(0, 8)
      : [],
    genres: Array.isArray(parsed.genres)
      ? parsed.genres.filter((g): g is string => typeof g === 'string' && g.trim().length > 0).slice(0, 5)
      : [],
    language:
      typeof parsed.language === 'string' && parsed.language.trim() ? parsed.language.trim() : undefined,
    country:
      typeof parsed.country === 'string' && parsed.country.trim() ? parsed.country.trim() : undefined,
    rating: typeof parsed.rating === 'string' && parsed.rating.trim() ? parsed.rating.trim() : undefined,
    soundtrackNote:
      typeof parsed.soundtrackNote === 'string' && parsed.soundtrackNote.trim()
        ? parsed.soundtrackNote.trim()
        : undefined,
    whereToWatch,
    alternatives,
    sources: citations,
    analyzedFrames,
    accessWarning,
    followUpSuggestions: Array.isArray(parsed.followUpSuggestions)
      ? parsed.followUpSuggestions
          .filter((q): q is string => typeof q === 'string' && q.trim().length > 0)
          .slice(0, 3)
      : [],
  };
}

export async function answerSceneQuestion(params: {
  title: string;
  year?: string;
  sceneContext?: string;
  question: string;
}): Promise<SceneAnswer> {
  const ai = getAiClient();
  const title = params.title.trim().slice(0, 160);
  const year = (params.year || '').trim().slice(0, 20);
  const sceneContext = (params.sceneContext || '').trim().slice(0, 600);
  const question = params.question.trim().slice(0, 500);

  if (!title || !question) {
    const err = new Error('Title and question are required.');
    (err as Error & { status?: number }).status = 400;
    throw err;
  }

  const interaction = await ai.interactions.create({
    model: GEMINI_MODEL,
    system_instruction:
      'You are CineTrace, a concise and knowledgeable film expert. Answer the viewer’s question about this movie/show/scene clearly in 2–4 sentences (avoid unrequested ending spoilers). Verify facts like songs, filming locations, actors, or sequels using Google Search.',
    input: `Title: ${title}${year ? ` (${year})` : ''}\nScene context: ${sceneContext || 'General'}\nViewer question: ${question}`,
    tools: [{ type: 'google_search' }],
    store: false,
  });

  return {
    answer: interaction.output_text?.trim() || 'I could not verify an answer for that question right now.',
    sources: extractUrlCitations(interaction.steps),
  };
}

export { mapUpstreamError };
