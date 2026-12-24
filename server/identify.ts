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
  SimilarTitle,
  SourceCitation,
  StreamingOption,
} from '../src/types.ts';
import { extractClipMetadata, validateExternalUrl } from './clipMeta.ts';
import { lookupRealMoviePoster } from './moviePoster.ts';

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

const NOT_VERIFIED_NOTE = 'Live web search was unavailable, so this answer was not verified online.';

// Tried in order when a model is overloaded, rate limited or too slow.
const MODELS = [GEMINI_MODEL, 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];
const MODEL_TIMEOUT_MS = 20_000;

type InteractionParams = Record<string, unknown> & { tools?: unknown[] };

// Google Search grounding has its own quota. When it is used up (429), answer
// without web tools instead of failing the whole request.
async function createInteraction(ai: GoogleGenAI, params: InteractionParams) {
  let useTools = Boolean(params.tools);
  let lastError: unknown;
  for (const model of MODELS) {
    for (;;) {
      const { tools, ...rest } = params;
      const body = { ...rest, ...(useTools ? { tools } : {}), model, stream: false };
      try {
        const interaction = await ai.interactions.create(
          body as unknown as Parameters<GoogleGenAI['interactions']['create']>[0] & { stream: false },
          { maxRetries: 0, timeout: MODEL_TIMEOUT_MS }
        );
        return { interaction, grounded: useTools };
      } catch (err) {
        lastError = err;
        const { status, name } = err as { status?: number; name?: string };
        if (status === 429 && useTools) {
          useTools = false;
          continue;
        }
        if (status === 429 || (status && status >= 500) || name === 'APIConnectionTimeoutError') break;
        throw err;
      }
    }
  }
  throw lastError;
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
    iconicLine: { type: 'string' },
    trivia: { type: 'string' },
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
    similarTitles: {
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
          reason: { type: 'string' },
        },
        required: ['title', 'year', 'mediaType', 'reason'],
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
    'similarTitles',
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

  const pass1System = `You are CineTrace, a world-class film, TV series, anime, K-drama, Bollywood, South Indian, and regional cinema recognition specialist (like Shazam for movie clips).
Strict Honesty & Accuracy Rules:
1. NEVER make up, guess randomly, or invent a movie title. If a social media URL is private/login-walled (such as an Instagram Reel, Facebook video, or private TikTok with NO accessible caption/thumbnail/frames) and web search + url_context cannot reveal what is inside that exact clip, set verdict to "needs_clues", set title to "Unconfirmed Title", confidence under 25, and clearly tell the user to upload a screenshot or short clip.
2. When you DO have visual frames, clip metadata, YouTube video ID/title, or a scene description, verify the EXACT real movie/show/anime/K-drama title, year, cast, director, IMDb/MAL rating, season/episode, and streaming platforms in ${region} using Google Search.
3. Ignore fan-edit overlays, vertical cropping, speed-ups, or swapped TikTok/Reel background music when matching the underlying real movie or series.
4. For Hindi, Bollywood, Tamil, Telugu, Malayalam, Kannada, Korean, Japanese anime, and Hollywood clips alike, use the authentic official English/Romanized title (and put original script title in originalTitle when relevant).
5. Include:
   - Exact approximate scene timestamp or episode position (verify when known; never fabricate exact seconds if unknown—state approximate moment honestly)
   - Spoiler-free synopsis
   - 1 iconic verified line/quote from the movie/scene if known (leave blank if unsure)
   - 1 interesting verified behind-the-scenes trivia fact about this movie/scene
   - 2–3 runner-up alternative matches if uncertain
   - 3 real similar movies/shows viewers who liked this would enjoy
   - 3 helpful follow-up questions.`;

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
    text: `Identify the real movie, TV series, anime, or show from this submission and verify details with web search:\n\n${contextLines.join('\n')}\n\nProvide a thorough factual breakdown covering: exact verdict (exact/strong/likely/needs_clues), confidence %, title, original title, media type, year, runtime or episode info, season/episode if applicable, approximate scene timestamp, scene title & explanation of how this clip matches, spoiler-free synopsis, director/creator, lead cast, genres, language, country, rating, soundtrack note, optional iconic quote, optional verified trivia fact, streaming platforms in ${region}, 2–3 alternative matches, 3 similar movies/shows to watch next, any access warning, and 3 follow-up questions.`,
  });

  const tools: Array<{ type: 'google_search' } | { type: 'url_context' }> = [{ type: 'google_search' }];
  if (validatedUrl) {
    tools.push({ type: 'url_context' });
  }

  const { interaction: pass1, grounded } = await createInteraction(ai, {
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

  const { interaction: pass2 } = await createInteraction(ai, {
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

  const title = typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.trim() : 'Unconfirmed Title';
  const year = typeof parsed.year === 'string' ? parsed.year.trim() : '';

  // Enrich confirmed real matches with real official movie/TV/anime poster artwork from iTunes, TVMaze, Jikan, or Wikipedia
  const posterMatch =
    verdict !== 'needs_clues' && title !== 'Unconfirmed Title'
      ? await lookupRealMoviePoster(title, year, mediaType)
      : {};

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

  const similarTitles: SimilarTitle[] = Array.isArray(parsed.similarTitles)
    ? parsed.similarTitles
        .filter((s): s is Record<string, unknown> => !!s && typeof s === 'object' && typeof s.title === 'string')
        .slice(0, 4)
        .map((s) => ({
          title: String(s.title).trim(),
          year: typeof s.year === 'string' ? s.year.trim() : '',
          mediaType: (validMediaTypes.has(String(s.mediaType)) ? String(s.mediaType) : 'Unknown') as MediaCategory,
          reason: typeof s.reason === 'string' ? s.reason.trim() : '',
        }))
    : [];

  const modelWarning = typeof parsed.accessWarning === 'string' ? parsed.accessWarning.trim() : '';
  const clipWarning =
    (!/^(none|n\/a|no\b)/i.test(modelWarning) && modelWarning) ||
    (!clipMeta?.metadataAccessible && clipMeta?.accessNote ? clipMeta.accessNote : undefined);
  const accessWarning = [grounded ? undefined : NOT_VERIFIED_NOTE, clipWarning].filter(Boolean).join(' ') || undefined;

  const rating =
    (typeof parsed.rating === 'string' && parsed.rating.trim()) || posterMatch.verifiedRating || undefined;

  const runtimeOrEpisodes =
    (typeof parsed.runtimeOrEpisodes === 'string' && parsed.runtimeOrEpisodes.trim()) ||
    posterMatch.verifiedRuntime ||
    undefined;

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
    title,
    originalTitle:
      typeof parsed.originalTitle === 'string' && parsed.originalTitle.trim()
        ? parsed.originalTitle.trim()
        : undefined,
    mediaType,
    year: year || posterMatch.verifiedYear || '',
    runtimeOrEpisodes,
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
    rating,
    contentRating: posterMatch.contentRating,
    soundtrackNote:
      typeof parsed.soundtrackNote === 'string' && parsed.soundtrackNote.trim()
        ? parsed.soundtrackNote.trim()
        : undefined,
    iconicLine:
      typeof parsed.iconicLine === 'string' && parsed.iconicLine.trim()
        ? parsed.iconicLine.trim()
        : undefined,
    trivia:
      typeof parsed.trivia === 'string' && parsed.trivia.trim() ? parsed.trivia.trim() : undefined,
    posterDataUrl: posterMatch.posterDataUrl,
    posterSource: posterMatch.posterSource,
    officialInfoUrl:
      posterMatch.officialInfoUrl && isSafeHttpUrl(posterMatch.officialInfoUrl)
        ? posterMatch.officialInfoUrl
        : undefined,
    whereToWatch,
    alternatives,
    similarTitles,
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

  const { interaction, grounded } = await createInteraction(ai, {
    system_instruction:
      'You are CineTrace, a concise and knowledgeable film expert. Answer the viewer’s question about this movie/show/scene clearly in 2–4 sentences (avoid unrequested ending spoilers). Verify facts like songs, filming locations, actors, or sequels using Google Search.',
    input: `Title: ${title}${year ? ` (${year})` : ''}\nScene context: ${sceneContext || 'General'}\nViewer question: ${question}`,
    tools: [{ type: 'google_search' }],
    store: false,
  });

  return {
    answer: interaction.output_text?.trim()
      ? `${interaction.output_text.trim()}${grounded ? '' : ` (${NOT_VERIFIED_NOTE})`}`
      : 'I could not verify an answer for that question right now.',
    sources: extractUrlCitations(interaction.steps),
  };
}

export { mapUpstreamError };
