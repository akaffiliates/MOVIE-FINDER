import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import type {
  AlternativeMatch,
  AnalysisMethod,
  ClipPreviewMeta,
  FeaturedExample,
  FramePayload,
  IdentificationResult,
  IdentifyRequest,
  MediaCategory,
  SceneAnswer,
  SimilarTitle,
  SourceCitation,
  StreamingOption,
  StrictCineTraceJson,
  VideoPayload,
} from '../src/types.ts';
import {
  detectVideoMimeType,
  extractClipMetadata,
  extractYouTubeVideoId,
  validateExternalUrl,
} from './clipMeta.ts';
import { lookupRealMoviePoster } from './moviePoster.ts';
import { searchFilmCluesOnWikipedia } from './wikiSearch.ts';

const PRIMARY_MODEL = 'gemini-3.5-flash-lite';
const FALLBACK_MODEL = 'gemini-helium';
const ALLOWED_FRAME_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_VIDEO_MIME_TYPES = new Set(['video/mp4', 'video/webm', 'video/quicktime', 'video/ogg']);
const MAX_FRAMES = 20;
const MAX_FRAME_BASE64_LENGTH = 5 * 1024 * 1024;
const MAX_VIDEO_BASE64_LENGTH = 19 * 1024 * 1024; // ~14 MB raw
const AI_CALL_TIMEOUT_MS = 45_000;

type InputBlock =
  | { type: 'text'; text: string }
  | { type: 'image'; mime_type: string; data: string }
  | { type: 'video'; uri: string; mime_type?: string }
  | { type: 'video'; data: string; mime_type: string };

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

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  return Promise.race([
    promise.finally(() => clearTimeout(timer)),
    new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        const err = new Error(`${label} timed out. Please try again.`);
        (err as Error & { status?: number }).status = 504;
        reject(err);
      }, ms);
    }),
  ]);
}

function sanitizeFrames(rawFrames: unknown): FramePayload[] {
  if (!Array.isArray(rawFrames)) return [];
  const valid: FramePayload[] = [];
  for (const item of rawFrames) {
    if (valid.length >= MAX_FRAMES) break;
    if (!item || typeof item !== 'object') continue;
    const f = item as { mimeType?: unknown; data?: unknown; timestamp?: unknown; role?: unknown };
    if (typeof f.mimeType !== 'string' || typeof f.data !== 'string') continue;
    const mime = f.mimeType.toLowerCase() === 'image/jpg' ? 'image/jpeg' : f.mimeType.toLowerCase();
    if (!ALLOWED_FRAME_MIME_TYPES.has(mime)) continue;
    const stripped = f.data.replace(/^data:image\/[a-zA-Z+]+;base64,/, '').trim();
    if (!stripped || stripped.length > MAX_FRAME_BASE64_LENGTH) continue;
    const ts = typeof f.timestamp === 'string' && f.timestamp.trim() ? f.timestamp.trim().slice(0, 36) : undefined;
    const role: FramePayload['role'] = f.role === 'detail' ? 'detail' : 'primary';
    valid.push({ mimeType: mime, data: stripped, timestamp: ts, role });
  }
  return valid;
}

function sanitizeVideo(rawVideo: unknown): VideoPayload | null {
  if (!rawVideo || typeof rawVideo !== 'object') return null;
  const v = rawVideo as { mimeType?: unknown; data?: unknown; durationSeconds?: unknown };
  if (typeof v.mimeType !== 'string' || typeof v.data !== 'string') return null;
  const mime = v.mimeType.split(';')[0].trim().toLowerCase();
  if (!ALLOWED_VIDEO_MIME_TYPES.has(mime)) return null;
  const stripped = v.data.replace(/^data:video\/[a-zA-Z0-9.+-]+;base64,/, '').trim();
  if (!stripped || stripped.length > MAX_VIDEO_BASE64_LENGTH) return null;
  const durationSeconds =
    typeof v.durationSeconds === 'number' && Number.isFinite(v.durationSeconds) && v.durationSeconds > 0
      ? v.durationSeconds
      : undefined;
  return { mimeType: mime, data: stripped, durationSeconds };
}

function normalizeNullableText(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (
    !trimmed ||
    trimmed.toLowerCase() === 'null' ||
    trimmed.toLowerCase() === 'unknown' ||
    trimmed.toLowerCase() === 'n/a' ||
    trimmed.toLowerCase() === 'none'
  ) {
    return null;
  }
  return trimmed;
}

function normalizeNullableInt(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n);
}

// Strict CineTrace identification contract + optional verified enrichment fields
const IDENTIFICATION_SCHEMA = {
  type: 'object',
  properties: {
    status: {
      type: 'string',
      enum: ['identified', 'uncertain'],
      description: 'Return "identified" ONLY when evidence across frames/clues confirms the exact title. Otherwise "uncertain".',
    },
    movie_title: {
      type: 'string',
      description: 'Exact official movie or TV series title. Return "unknown" if evidence is insufficient.',
    },
    release_year: {
      type: 'string',
      description: 'Exact 4-digit release year if known, otherwise empty string "". Never invent a year.',
    },
    type: {
      type: 'string',
      enum: ['movie', 'series'],
    },
    season: {
      type: ['integer', 'null'],
      description: 'Season number if a TV series and verified, otherwise null.',
    },
    episode: {
      type: ['integer', 'null'],
      description: 'Episode number if a TV series and verified, otherwise null.',
    },
    confidence: {
      type: 'integer',
      description: 'Honest confidence score 0-100 based strictly on concrete evidence.',
    },
    matching_evidence: {
      type: 'array',
      items: { type: 'string' },
      description: 'Concrete frame-by-frame evidence (actors, characters, locations, costumes, props, dialogue, composition, cross-frame consistency).',
    },
    alternative_matches: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          movie_title: { type: 'string' },
          release_year: { type: 'string' },
          type: { type: 'string', enum: ['movie', 'series'] },
          confidence: { type: 'integer' },
          reason: { type: 'string' },
        },
        required: ['movie_title', 'release_year', 'type', 'confidence', 'reason'],
      },
    },
    scene_description: {
      type: 'string',
      description: 'Objective description of the matching scene based only on observed frames/clues and verified knowledge.',
    },
    timestamp: {
      type: ['string', 'null'],
      description: 'Verified timestamp only if genuinely known (e.g. "01:14:20"). Otherwise null—never invent a timestamp.',
    },
    visible_actors: {
      type: 'array',
      items: { type: 'string' },
      description: 'Names of real actors/actresses genuinely recognized from faces in the frame(s) or video. Empty array if unrecognized.',
    },
    on_screen_text: {
      type: 'array',
      items: { type: 'string' },
      description: 'OCR: hardcoded subtitles, dialogue captions, character names, title cards, or film text read from frames. Exclude social UI clutter (like/share/@handles).',
    },
    dialogue_snippet: {
      type: 'string',
      description: 'Exact spoken dialogue heard in audio OR subtitle line read across frames. Empty string if none.',
    },
    scene_keywords: {
      type: 'array',
      items: { type: 'string' },
      description: '3-6 concise concrete nouns/actions describing the scene for database verification (e.g. "yellow shirt", "knife", "courtroom", "rain").',
    },
    ignored_noise: {
      type: 'string',
      description: 'Social media overlays, filters, mirroring, watermarks, or swapped background music ignored during analysis.',
    },
    candidate_comparison: {
      type: 'array',
      items: { type: 'string' },
      description: 'Briefly compare 2-4 plausible candidate movies/shows against the observed visual/audio evidence before deciding.',
    },
    // Additional UI enrichment fields
    original_title: { type: 'string' },
    media_category: {
      type: 'string',
      enum: ['Movie', 'TV Series', 'Anime', 'K-Drama', 'Documentary', 'Short Film', 'Web Series', 'Unknown'],
    },
    runtime_or_episodes: { type: 'string' },
    scene_title: { type: 'string' },
    synopsis: { type: 'string' },
    director_or_creator: { type: 'string' },
    cast: { type: 'array', items: { type: 'string' } },
    genres: { type: 'array', items: { type: 'string' } },
    language: { type: 'string' },
    country: { type: 'string' },
    rating: { type: 'string' },
    soundtrack_note: { type: 'string' },
    iconic_line: { type: 'string' },
    trivia: { type: 'string' },
    access_warning: { type: 'string' },
    where_to_watch: {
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
    similar_titles: {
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
    follow_up_suggestions: {
      type: 'array',
      items: { type: 'string' },
    },
  },
  required: [
    'status',
    'movie_title',
    'release_year',
    'type',
    'season',
    'episode',
    'confidence',
    'matching_evidence',
    'alternative_matches',
    'scene_description',
    'timestamp',
    'media_category',
    'synopsis',
    'cast',
    'genres',
    'where_to_watch',
    'similar_titles',
    'follow_up_suggestions',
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
      message: 'Gemini API quota limit reached right now. Please wait a few seconds and try again.',
    };
  }
  if (status === 400 || status === 422) {
    return { status: 400, message: rawMsg };
  }
  if (status === 504) {
    return { status: 504, message: rawMsg };
  }
  return {
    status: 500,
    message: 'Unable to complete identification right now. Please try again shortly.',
  };
}

function isRetryableError(err: unknown): boolean {
  const anyErr = err as { status?: number; message?: string };
  const status = typeof anyErr?.status === 'number' ? anyErr.status : 0;
  const msg = typeof anyErr?.message === 'string' ? anyErr.message : '';
  return (
    status === 429 ||
    status === 500 ||
    status === 503 ||
    status === 504 ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('timed out')
  );
}

async function tryUrlContextLookup(ai: GoogleGenAI, url: string): Promise<string> {
  try {
    const res = await withTimeout(
      ai.interactions.create({
        model: PRIMARY_MODEL,
        system_instruction:
          'Fetch the given social media URL and report ONLY factual visible information (title, caption, hashtags, creator, comments, or movie/show title mentioned). If blocked by a login wall or inaccessible, respond with exactly: BLOCKED',
        input: `Extract any visible movie clip metadata, caption, hashtags, or title hints from this URL: ${url}`,
        tools: [{ type: 'url_context' }],
        store: false,
      }),
      8000,
      'URL context check'
    );
    const text = res.output_text?.trim() || '';
    if (!text || text.toUpperCase() === 'BLOCKED' || text.toLowerCase().includes('unable to access')) {
      return '';
    }
    return text.slice(0, 900);
  } catch {
    return '';
  }
}

async function callGeminiSingleModel(
  ai: GoogleGenAI,
  model: string,
  systemInstruction: string,
  inputBlocks: InputBlock[],
  timeoutMs = AI_CALL_TIMEOUT_MS
): Promise<string> {
  const response = await withTimeout(
    ai.interactions.create({
      model,
      system_instruction: systemInstruction,
      input: inputBlocks as unknown as string,
      generation_config: model === FALLBACK_MODEL ? { thinking_level: 'medium' } : undefined,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: IDENTIFICATION_SCHEMA,
      },
      store: false,
    }),
    timeoutMs,
    'Movie identification'
  );
  const out = response.output_text?.trim();
  if (!out) {
    throw new Error('Empty response from Gemini API.');
  }
  return out;
}

async function callGeminiStructured(
  ai: GoogleGenAI,
  systemInstruction: string,
  inputBlocks: InputBlock[],
  timeoutMs = AI_CALL_TIMEOUT_MS
): Promise<{ json: string; modelUsed: string }> {
  const modelsToTry = [PRIMARY_MODEL, FALLBACK_MODEL];
  let lastErr: unknown;

  for (const model of modelsToTry) {
    try {
      const json = await callGeminiSingleModel(ai, model, systemInstruction, inputBlocks, timeoutMs);
      return { json, modelUsed: model };
    } catch (err) {
      lastErr = err;
      if (!isRetryableError(err)) throw err;
    }
  }
  throw lastErr;
}

function buildUncertainResult(params: {
  mode: IdentifyRequest['mode'];
  analysisMethod: AnalysisMethod;
  analysisLabel: string;
  validatedUrl?: string;
  platformName?: string;
  region: string;
  reason: string;
  synopsis: string;
  warning?: string;
  analyzedFrames?: string[];
  querySummary?: string;
}): IdentificationResult {
  const strictJson: StrictCineTraceJson = {
    status: 'uncertain',
    movie_title: 'unknown',
    release_year: '',
    type: 'movie',
    season: null,
    episode: null,
    confidence: 0,
    matching_evidence: [],
    alternative_matches: [],
    scene_description: params.reason,
    timestamp: null,
  };

  return {
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    inputMode: params.mode || 'url',
    analysisMethod: params.analysisMethod,
    analysisLabel: params.analysisLabel,
    sourceUrl: params.validatedUrl,
    platform: params.platformName,
    querySummary: params.querySummary || `${params.platformName || 'Social'} clip link`,
    region: params.region,
    verdict: 'needs_clues',
    status: 'uncertain',
    confidence: 0,
    title: 'Movie not identified',
    mediaType: 'Unknown',
    year: '',
    season: null,
    episode: null,
    sceneExplanation: params.reason,
    matchingEvidence: [],
    synopsis: params.synopsis,
    cast: [],
    genres: [],
    whereToWatch: [],
    alternatives: [],
    similarTitles: [],
    sources: [],
    analyzedFrames: params.analyzedFrames || [],
    accessWarning: params.warning,
    followUpSuggestions: [],
    strictJson,
  };
}

export async function runMovieIdentification(req: IdentifyRequest): Promise<IdentificationResult> {
  const ai = getAiClient();
  const mode = req.mode || 'url';
  const region = typeof req.region === 'string' && req.region.trim() ? req.region.trim().slice(0, 60) : 'Global';
  const hint = typeof req.hint === 'string' ? req.hint.trim().slice(0, 600) : '';
  const description = typeof req.description === 'string' ? req.description.trim().slice(0, 1500) : '';
  const lookupTitle = typeof req.lookupTitle === 'string' ? req.lookupTitle.trim().slice(0, 180) : '';
  const lookupYear = typeof req.lookupYear === 'string' ? req.lookupYear.trim().slice(0, 10) : '';
  const effectiveDescription =
    lookupTitle
      ? `Look up verified official details, cast, synopsis, and streaming availability in ${region} for "${lookupTitle}"${lookupYear ? ` (${lookupYear})` : ''}.`
      : description;
  const refinement = typeof req.refinement === 'string' ? req.refinement.trim().slice(0, 600) : '';
  const previousTitle = typeof req.previousTitle === 'string' ? req.previousTitle.trim().slice(0, 160) : '';

  const userFrames = sanitizeFrames(req.frames);
  const uploadedVideo = sanitizeVideo(req.video);
  let clipMeta: ClipPreviewMeta | null = null;
  let extraClues: string[] = [];
  let allFrames: FramePayload[] = [...userFrames];
  let validatedUrl: string | undefined;
  let canonicalVideoUri: string | undefined;
  let canonicalVideoMime: string | undefined;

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
    extraClues = extracted.extraClues;

    // Detect Path A (YouTube), Path B (Direct MP4/WebM), or Path B2 (Public og:video/X/Reddit/TikTok/IG mp4)
    const ytId = extractYouTubeVideoId(parsed);
    const directMime = detectVideoMimeType(parsed);
    if (ytId) {
      canonicalVideoUri = `https://www.youtube.com/watch?v=${ytId}`;
    } else if (directMime && clipMeta.supportsDirectVideoAnalysis) {
      canonicalVideoUri = clipMeta.url;
      canonicalVideoMime = directMime;
    } else if (extracted.publicVideoUri) {
      canonicalVideoUri = extracted.publicVideoUri;
      canonicalVideoMime = extracted.publicVideoMime || 'video/mp4';
    }

    allFrames = [...userFrames, ...extracted.frames].slice(0, MAX_FRAMES);

    if (!canonicalVideoUri && !clipMeta.metadataAccessible && allFrames.length === 0) {
      const urlCtx = await tryUrlContextLookup(ai, validatedUrl);
      if (urlCtx) {
        extraClues.push(`Fetched URL context:\n${urlCtx}`);
        clipMeta.metadataAccessible = true;
      }
    }
  }

  if (!validatedUrl && !uploadedVideo && allFrames.length === 0 && !effectiveDescription && !hint && !refinement) {
    const err = new Error('Please paste a video URL or upload a screenshot / short video clip.');
    (err as Error & { status?: number }).status = 400;
    throw err;
  }

  // Never guess from a login-walled or inaccessible link with zero video, frames, or clues
  if (
    validatedUrl &&
    !canonicalVideoUri &&
    !uploadedVideo &&
    !clipMeta?.title &&
    !clipMeta?.description &&
    extraClues.length === 0 &&
    allFrames.length === 0 &&
    !hint &&
    !effectiveDescription &&
    !refinement
  ) {
    const platformName = clipMeta?.platform || 'This platform';
    return buildUncertainResult({
      mode,
      analysisMethod: 'unavailable',
      analysisLabel: 'Video access blocked by platform',
      validatedUrl,
      platformName,
      region,
      reason: `${platformName} blocked automated video access to this link, so no video stream, frames, dialogue, or captions were available to analyze.`,
      synopsis:
        'Evidence is insufficient to identify a movie. Take 1 clear screenshot or screen-record a short clip and upload it below for an accurate match.',
      warning:
        clipMeta?.accessNote ||
        `${platformName} blocked direct video access. Upload a screenshot or short video clip below to identify the exact movie.`,
    });
  }

  const contextLines: string[] = [];
  if (validatedUrl) contextLines.push(`Clip URL: ${validatedUrl}`);
  if (clipMeta) {
    contextLines.push(`Platform: ${clipMeta.platform}`);
    if (clipMeta.title) contextLines.push(`Post / Video Title: ${clipMeta.title}`);
    if (clipMeta.author) contextLines.push(`Creator / Channel: ${clipMeta.author}`);
    if (clipMeta.description) contextLines.push(`Caption / Description: ${clipMeta.description}`);
  }
  for (const clue of extraClues) {
    contextLines.push(clue);
  }
  if (effectiveDescription) contextLines.push(`Lookup context: ${effectiveDescription}`);
  if (hint) contextLines.push(`User hint / caption: ${hint}`);
  if (previousTitle && refinement) {
    contextLines.push(
      `Previous candidate "${previousTitle}" was rejected by the user. New correction: ${refinement}. Re-examine ALL frames/video and evidence strictly.`
    );
  } else if (refinement) {
    contextLines.push(`User refinement: ${refinement}`);
  }
  contextLines.push(`Streaming region preference: ${region}`);

  const systemInstruction = `You are CineTrace, a world-class movie, web series, TV show, and anime identification engine modeled on multi-modal clip recognition ("Shazam for movies").

Your task is to identify the EXACT movie, web series, TV show, or anime from the supplied video, audio/dialogue, timestamped frames, or screenshot/thumbnail.

TRACE MULTI-MODAL IDENTIFICATION PROTOCOL:
1. NOISE FILTERING: Social media clips often contain creator watermarks, TikTok/Reels/Shorts UI bars, reaction borders, text memes, heavy color filters, flipped/mirrored footage, cropped 9:16 framing, speed ramps, or swapped trending background music. Explicitly IGNORE those edits and focus on the underlying movie/show footage. Record ignored edits in ignored_noise.
2. OCR & SUBTITLES: Read any hardcoded subtitles, dialogue captions, character names, shop/location signs, title cards, or film text in on_screen_text. Capture spoken or subtitled lines in dialogue_snippet.
3. ACTOR-FIRST VISUAL RECOGNITION: Inspect every visible face closely (eyes, jawline, age/era, facial hair, glasses, scars, expression) and record genuinely recognizable real actors/actresses in visible_actors — covering Bollywood/Hindi, South Indian (Telugu, Tamil, Malayalam, Kannada), Bengali/Marathi/Punjabi, Hollywood, K-Drama, C-Drama, Japanese/Anime characters, and OTT web series (Netflix, Prime Video, Hotstar, SonyLIV, Zee5, JioCinema).
4. CINEMATOGRAPHY & SCENE FINGERPRINT: Record 3-6 concise concrete nouns/props/actions in scene_keywords (wardrobe, lighting, weapon/prop, setting, confrontation, era). Track scene progression across ALL supplied frames/timestamps — not just frame 1.
5. CANDIDATE COMPARISON: Cross-reference recognized actors + dialogue/OCR + scene fingerprint to recall the exact title and compare 2-4 plausible candidate works in candidate_comparison before choosing.
6. SINGLE-FRAME / EDITED CLIP RULE: If actors and/or iconic scene composition genuinely identify the movie/show, set status to "identified" with honest confidence (e.g. 55-95%) and list close runner-ups in alternative_matches. If you recognize an actor or strong clue but cannot confirm the single exact title yet, set status to "uncertain", explain who/what you see, and STILL populate visible_actors, on_screen_text, dialogue_snippet, scene_keywords, and 2-4 plausible alternative_matches so our database verifier can cross-check!
7. HONESTY RULE: For blank images, solid colors, unidentifiable blurs, non-movie random photos, or clips with zero recognizable clues, set status to "uncertain", movie_title to "unknown", visible_actors to [], on_screen_text to [], dialogue_snippet to "", and alternative_matches to []. Never invent titles, release years, actors, dialogue, or timestamps.

For confirmed matches, also populate official English/Romanized movie_title, original_title if non-English, media_category, spoiler-free synopsis, director_or_creator, cast, genres, language (original language), country, rating only if known, where_to_watch in ${region}, iconic_line only if genuinely known, trivia, similar_titles, and 3 follow_up_suggestions.`;

  let analysisMethod: AnalysisMethod = 'text_description';
  let analysisLabel = 'Text description analyzed';
  let jsonStr = '';
  let modelUsed = PRIMARY_MODEL;
  let lastInputBlocks: InputBlock[] = [];
  let videoFallbackWarning: string | undefined;

  // PATH A & B: Native YouTube URL or Direct Public Video URL (actual video + audio)
  if (canonicalVideoUri) {
    const videoBlock: InputBlock = canonicalVideoMime
      ? { type: 'video', uri: canonicalVideoUri, mime_type: canonicalVideoMime }
      : { type: 'video', uri: canonicalVideoUri };
    const videoInput: InputBlock[] = [
      videoBlock,
      {
        type: 'text',
        text: `Watch and listen carefully to this entire video (visuals, actors, dialogue, music, text, and scene progression) following the ACTOR-FIRST IDENTIFICATION PROTOCOL. Compare candidates before deciding and return structured JSON.\n\n${contextLines.join('\n')}`,
      },
    ];

    try {
      const res = await callGeminiStructured(ai, systemInstruction, videoInput, 50_000);
      jsonStr = res.json;
      modelUsed = res.modelUsed;
      lastInputBlocks = videoInput;
      analysisMethod = 'video_uri';
      analysisLabel = 'Full video & audio analyzed';
    } catch (videoErr) {
      // If YouTube/direct video URI failed (e.g. private/age-restricted/unsupported format), fall back ONLY if we have frames/metadata
      if (allFrames.length === 0 && !clipMeta?.title && !description && !hint) {
        const mapped = mapUpstreamError(videoErr);
        return buildUncertainResult({
          mode,
          analysisMethod: 'unavailable',
          analysisLabel: 'Direct video could not be accessed',
          validatedUrl,
          platformName: clipMeta?.platform || 'Video Link',
          region,
          reason: `Could not analyze the actual video stream (${mapped.message}). The video may be private, region-locked, or unsupported.`,
          synopsis: 'Please download the clip or upload a short MP4/WebM video or screenshots for accurate identification.',
          warning: 'Direct video stream could not be analyzed. Upload the video file or screenshots instead.',
        });
      }
      videoFallbackWarning =
        'Full video stream could not be accessed directly (it may be private or restricted). Result is based on available thumbnail/frames and metadata only—upload the video for higher accuracy.';
    }
  }

  // PATH C: Inline uploaded short video (actual motion + audio)
  if (!jsonStr && uploadedVideo) {
    const videoInput: InputBlock[] = [
      {
        type: 'video',
        mime_type: uploadedVideo.mimeType,
        data: uploadedVideo.data,
      },
    ];
    // Include up to 6 evenly spaced sharp reference frames across the clip alongside the video
    const primaryPool = allFrames.filter((f) => f.role !== 'detail');
    const chosenRefFrames: FramePayload[] = [];
    if (primaryPool.length <= 6) {
      chosenRefFrames.push(...primaryPool);
    } else {
      for (let i = 0; i < 6; i++) {
        const idx = Math.round((i * (primaryPool.length - 1)) / 5);
        chosenRefFrames.push(primaryPool[idx]);
      }
    }
    chosenRefFrames.forEach((frame, idx) => {
      videoInput.push({
        type: 'text',
        text: `Reference Frame ${idx + 1} of ${chosenRefFrames.length}${frame.timestamp ? ` [${frame.timestamp}]` : ''}:`,
      });
      videoInput.push({
        type: 'image',
        mime_type: frame.mimeType,
        data: frame.data,
      });
    });
    videoInput.push({
      type: 'text',
      text: `Watch and listen carefully to this uploaded video clip and its reference frames following the ACTOR-FIRST IDENTIFICATION PROTOCOL. Compare candidates before deciding and return structured JSON.\n\n${contextLines.join('\n')}`,
    });

    try {
      const res = await callGeminiStructured(ai, systemInstruction, videoInput, 55_000);
      jsonStr = res.json;
      modelUsed = res.modelUsed;
      lastInputBlocks = videoInput;
      analysisMethod = 'video_upload';
      analysisLabel = 'Full video & audio analyzed';
    } catch (uploadErr) {
      if (allFrames.length === 0) {
        throw uploadErr;
      }
      videoFallbackWarning =
        'Direct video decoding fell back to extracted timestamped frames. Check the alternative candidates if the clip relies on dialogue.';
    }
  }

  // PATH D, E, F: Multi-frame upload, single screenshot, thumbnail-only fallback, or text description
  if (!jsonStr) {
    const inputBlocks: InputBlock[] = [];
    allFrames.forEach((frame, idx) => {
      const tsTag = frame.timestamp ? ` [${frame.timestamp}]` : '';
      inputBlocks.push({
        type: 'text',
        text: `Video Frame ${idx + 1} of ${allFrames.length}${tsTag}:`,
      });
      inputBlocks.push({
        type: 'image',
        mime_type: frame.mimeType,
        data: frame.data,
      });
    });

    inputBlocks.push({
      type: 'text',
      text: `Analyze ALL ${allFrames.length} supplied frame(s) and metadata below following the ACTOR-FIRST IDENTIFICATION PROTOCOL. Carefully identify visible actors (including Indian/Bollywood/South Indian, Korean, Anime, Hollywood, and OTT web series) and match the exact film/show. Return structured JSON.\n\n${contextLines.join('\n')}`,
    });

    const res = await callGeminiStructured(ai, systemInstruction, inputBlocks, AI_CALL_TIMEOUT_MS);
    jsonStr = res.json;
    modelUsed = res.modelUsed;
    lastInputBlocks = inputBlocks;

    const primaryCount = allFrames.filter((f) => f.role !== 'detail').length;
    const detailCount = allFrames.length - primaryCount;

    if (validatedUrl && userFrames.length === 0) {
      analysisMethod = primaryCount >= 2 ? 'multi_frame' : 'thumbnail_only';
      analysisLabel =
        primaryCount >= 2
          ? `${primaryCount} video frames analyzed`
          : primaryCount === 1
          ? 'Thumbnail & metadata only (1 image)'
          : 'Public metadata only (no video stream)';
    } else if (primaryCount > 1) {
      analysisMethod = 'multi_frame';
      analysisLabel = `${primaryCount} timestamped frames analyzed`;
    } else if (primaryCount === 1 && detailCount >= 2) {
      analysisMethod = 'image_upload';
      analysisLabel = `${allFrames.length}-view deep scan (full, faces, scene, subtitles)`;
    } else if (allFrames.length === 1) {
      analysisMethod = 'image_upload';
      analysisLabel = 'Single screenshot analyzed';
    } else {
      analysisMethod = 'text_description';
      analysisLabel = 'Text description analyzed';
    }
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(jsonStr) as Record<string, unknown>;
  } catch {
    throw new Error('Received an unexpected response format from the analyzer. Please try again.');
  }

  const parseCheck = (obj: Record<string, unknown>) => {
    const t = typeof obj.movie_title === 'string' ? obj.movie_title.trim() : '';
    const st = obj.status === 'identified' ? 'identified' : 'uncertain';
    const conf = Math.max(0, Math.min(100, Math.round(Number(obj.confidence) || 0)));
    const unk =
      !t ||
      t.toLowerCase() === 'unknown' ||
      t.toLowerCase() === 'unconfirmed title' ||
      t.toLowerCase() === 'n/a';
    const altsLen = Array.isArray(obj.alternative_matches) ? obj.alternative_matches.length : 0;
    return { t, st, conf, unk, altsLen };
  };

  let stage1Check = parseCheck(parsed);

  // STAGE 2 SMART ESCALATION: When the fast model is uncertain or low-confidence on a REAL non-blank frame/video,
  // escalate to gemini-helium for deeper actor/scene recognition!
  const hasRealVisualOrTextEvidence =
    allFrames.some((f) => f.data.length > 4000) ||
    Boolean(canonicalVideoUri) ||
    Boolean(uploadedVideo) ||
    Boolean(clipMeta?.title || clipMeta?.description);

  if (
    modelUsed === PRIMARY_MODEL &&
    hasRealVisualOrTextEvidence &&
    (stage1Check.st !== 'identified' || stage1Check.unk || stage1Check.conf < 72)
  ) {
    try {
      const stage1Scene =
        typeof parsed.scene_description === 'string' ? parsed.scene_description.trim().slice(0, 400) : '';
      const escalationBlocks: InputBlock[] = [
        ...lastInputBlocks,
        {
          type: 'text',
          text: `SECOND-PASS DEEP VERIFICATION: The fast first pass was uncertain${
            stage1Scene ? ` and observed: "${stage1Scene}"` : ''
          }. Carefully inspect every face, hair/glasses/wardrobe detail, lighting, hardcoded subtitles/OCR, props, and editing noise (consider mirrored/cropped/filtered social edits across Bollywood, South Indian Tamil/Telugu/Malayalam/Kannada, OTT web series, K-Drama, Anime, and Hollywood). Record any recognized actors, OCR text, dialogue snippet, and concrete scene keywords even if still unconfirmed. Only return "unknown" if genuinely unidentifiable.`,
        },
      ];
      const stage2Str = await callGeminiSingleModel(
        ai,
        FALLBACK_MODEL,
        systemInstruction,
        escalationBlocks,
        52_000
      );
      const stage2Parsed = JSON.parse(stage2Str) as Record<string, unknown>;
      const stage2Check = parseCheck(stage2Parsed);

      const stage2IsBetter =
        (stage2Check.st === 'identified' && !stage2Check.unk && (stage1Check.st !== 'identified' || stage1Check.unk || stage2Check.conf > stage1Check.conf)) ||
        (stage1Check.st !== 'identified' && stage2Check.st !== 'identified' && (stage2Check.altsLen > stage1Check.altsLen || stage2Check.conf > stage1Check.conf));

      if (stage2IsBetter) {
        parsed = stage2Parsed;
        stage1Check = stage2Check;
      }
    } catch {
      // Keep Stage 1 result gracefully if deeper pass times out or fails
    }
  }

  // STAGE 3 REAL DATABASE CROSS-CHECK (Wikipedia Plot/Cast/Dialogue Search):
  // Runs when still uncertain or confidence < 72 AND real OCR/dialogue/actor clues were extracted.
  let wikiMatchedUrl: string | undefined;
  const extractStrArr = (val: unknown, limit: number): string[] =>
    Array.isArray(val)
      ? val.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).map((x) => x.trim()).slice(0, limit)
      : [];

  const clueActors = extractStrArr(parsed.visible_actors, 6);
  const clueText = extractStrArr(parsed.on_screen_text, 6);
  const clueKeywords = extractStrArr(parsed.scene_keywords, 6);
  const clueDialogue = typeof parsed.dialogue_snippet === 'string' ? parsed.dialogue_snippet.trim() : '';

  if (
    hasRealVisualOrTextEvidence &&
    (stage1Check.st !== 'identified' || stage1Check.unk || stage1Check.conf < 72) &&
    (clueActors.length > 0 || clueText.length > 0 || clueDialogue.length >= 12)
  ) {
    try {
      const wikiHits = await searchFilmCluesOnWikipedia({
        visibleActors: clueActors,
        onScreenText: clueText,
        dialogueSnippet: clueDialogue,
        sceneKeywords: clueKeywords,
        extraTitleHint: hint || clipMeta?.title,
      });

      if (wikiHits.length > 0) {
        const wikiSummary = wikiHits
          .map((h, i) => `${i + 1}. "${h.title}"${h.year ? ` (${h.year})` : ''} — ${h.snippet}`)
          .join('\n');

        const verifyBlocks: InputBlock[] = [
          ...lastInputBlocks.slice(0, 6),
          {
            type: 'text',
            text: `STAGE 3 REAL DATABASE CROSS-CHECK: Based on the extracted clues (actors: ${
              clueActors.join(', ') || 'none'
            }; on-screen text: ${clueText.join(' | ') || 'none'}; dialogue: "${
              clueDialogue || 'none'
            }"), Wikipedia returned these real film/series records:\n\n${wikiSummary}\n\nRe-check the actual image/video against these real verified titles. If ONE genuinely matches the visible actors, props, setting, or dialogue, return status "identified" with that exact title, honest confidence, and concrete matching_evidence. If none genuinely match, stay "uncertain" and keep honest alternative_matches. Never force a wrong match!`,
          },
        ];

        const stage3Str = await callGeminiSingleModel(
          ai,
          PRIMARY_MODEL,
          systemInstruction,
          verifyBlocks,
          25_000
        );
        const stage3Parsed = JSON.parse(stage3Str) as Record<string, unknown>;
        const stage3Check = parseCheck(stage3Parsed);

        if (
          stage3Check.st === 'identified' &&
          !stage3Check.unk &&
          (stage1Check.st !== 'identified' || stage1Check.unk || stage3Check.conf >= stage1Check.conf + 5)
        ) {
          parsed = stage3Parsed;
          stage1Check = stage3Check;
          const hit = wikiHits.find((h) => h.title.toLowerCase() === stage3Check.t.toLowerCase());
          if (hit) wikiMatchedUrl = hit.url;
        } else if (stage1Check.st !== 'identified' && stage3Check.altsLen > stage1Check.altsLen) {
          parsed = stage3Parsed;
          stage1Check = stage3Check;
        }
      }
    } catch {
      // Keep Stage 1/2 result gracefully if Wikipedia verification times out
    }
  }

  const rawTitle = stage1Check.t;
  const rawStatus = stage1Check.st;
  const rawConfidence = stage1Check.conf;
  const isUnknownTitle = stage1Check.unk;

  const finalStatus: 'identified' | 'uncertain' =
    rawStatus === 'identified' && !isUnknownTitle && rawConfidence >= 45
      ? 'identified'
      : 'uncertain';

  const movieTitle = finalStatus === 'identified' || !isUnknownTitle ? rawTitle || 'unknown' : 'unknown';
  const releaseYear = normalizeNullableText(parsed.release_year) || '';
  const strictType: 'movie' | 'series' = parsed.type === 'series' ? 'series' : 'movie';
  const season = normalizeNullableInt(parsed.season);
  const episode = normalizeNullableInt(parsed.episode);
  const verifiedTimestamp = normalizeNullableText(parsed.timestamp);

  const visibleActors: string[] = Array.isArray(parsed.visible_actors)
    ? parsed.visible_actors
        .filter((a): a is string => typeof a === 'string' && a.trim().length > 0)
        .slice(0, 6)
    : [];
  const onScreenText: string[] = Array.isArray(parsed.on_screen_text)
    ? parsed.on_screen_text
        .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
        .slice(0, 4)
    : [];
  const dialogueSnippet =
    typeof parsed.dialogue_snippet === 'string' && parsed.dialogue_snippet.trim()
      ? parsed.dialogue_snippet.trim().slice(0, 180)
      : '';
  const ignoredNoise =
    typeof parsed.ignored_noise === 'string' && parsed.ignored_noise.trim()
      ? parsed.ignored_noise.trim().slice(0, 160)
      : '';

  const matchingEvidence: string[] = Array.isArray(parsed.matching_evidence)
    ? parsed.matching_evidence
        .filter((e): e is string => typeof e === 'string' && e.trim().length > 0)
        .slice(0, 10)
    : [];

  if (
    dialogueSnippet &&
    !matchingEvidence.some((e) => e.toLowerCase().includes(dialogueSnippet.slice(0, 20).toLowerCase()))
  ) {
    matchingEvidence.push(`Dialogue / subtitle read: “${dialogueSnippet}”`);
  }
  if (onScreenText.length > 0 && matchingEvidence.length < 10) {
    matchingEvidence.push(`On-screen text (OCR): ${onScreenText.join(' · ')}`);
  }
  if (ignoredNoise && matchingEvidence.length < 10) {
    matchingEvidence.push(`Social edit noise ignored: ${ignoredNoise}`);
  }
  if (
    visibleActors.length > 0 &&
    !matchingEvidence.some((e) => e.toLowerCase().includes(visibleActors[0].toLowerCase()))
  ) {
    matchingEvidence.unshift(`Visible actor(s) noted: ${visibleActors.join(', ')}`);
  }

  const strictAlternatives: StrictCineTraceJson['alternative_matches'] = Array.isArray(
    parsed.alternative_matches
  )
    ? parsed.alternative_matches
        .filter(
          (a): a is Record<string, unknown> =>
            !!a && typeof a === 'object' && typeof a.movie_title === 'string' && a.movie_title.trim().length > 0
        )
        .slice(0, 5)
        .map((a) => ({
          movie_title: String(a.movie_title).trim(),
          release_year: normalizeNullableText(a.release_year) || '',
          type: (a.type === 'series' ? 'series' : 'movie') as 'movie' | 'series',
          confidence: Math.max(0, Math.min(100, Math.round(Number(a.confidence) || 0))),
          reason: typeof a.reason === 'string' ? a.reason.trim() : '',
        }))
    : [];

  const sceneDescription =
    typeof parsed.scene_description === 'string' ? parsed.scene_description.trim() : '';

  const strictJson: StrictCineTraceJson = {
    status: finalStatus,
    movie_title: movieTitle,
    release_year: releaseYear,
    type: strictType,
    season,
    episode,
    confidence: rawConfidence,
    matching_evidence: matchingEvidence,
    alternative_matches: strictAlternatives,
    scene_description: sceneDescription,
    timestamp: verifiedTimestamp,
  };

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
  const rawCategory = typeof parsed.media_category === 'string' ? parsed.media_category : '';
  const mediaType: MediaCategory =
    finalStatus === 'uncertain' && movieTitle === 'unknown'
      ? 'Unknown'
      : validMediaTypes.has(rawCategory)
      ? (rawCategory as MediaCategory)
      : strictType === 'series'
      ? 'TV Series'
      : 'Movie';

  // Fetch real official poster & metadata ONLY when identified with sufficient evidence!
  const posterMatch =
    finalStatus === 'identified' && movieTitle !== 'unknown'
      ? await lookupRealMoviePoster(movieTitle, releaseYear, mediaType)
      : {};

  const verdict: IdentificationResult['verdict'] =
    finalStatus === 'uncertain' || movieTitle === 'unknown'
      ? 'needs_clues'
      : rawConfidence >= 88
      ? 'exact'
      : rawConfidence >= 68
      ? 'strong'
      : 'likely';

  const seasonEpisode =
    season && episode
      ? `S${String(season).padStart(2, '0')} · E${String(episode).padStart(2, '0')}`
      : season
      ? `Season ${season}`
      : undefined;

  const querySummary =
    clipMeta?.title ||
    (description ? description.slice(0, 90) : '') ||
    (validatedUrl ? `${clipMeta?.platform || 'Social'} clip link` : 'Uploaded clip frames');

  const uiFramePool = allFrames.filter((f) => f.role !== 'detail');
  const analyzedFrames = (uiFramePool.length > 0 ? uiFramePool : allFrames)
    .slice(0, 6)
    .map((f) => `data:${f.mimeType};base64,${f.data}`);

  const alternatives: AlternativeMatch[] = strictAlternatives.map((a) => ({
    title: a.movie_title,
    year: a.release_year,
    mediaType: a.type === 'series' ? 'TV Series' : 'Movie',
    confidence: a.confidence,
    reason: a.reason,
  }));

  const whereToWatch: StreamingOption[] = Array.isArray(parsed.where_to_watch)
    ? parsed.where_to_watch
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

  const similarTitles: SimilarTitle[] = Array.isArray(parsed.similar_titles)
    ? parsed.similar_titles
        .filter((s): s is Record<string, unknown> => !!s && typeof s === 'object' && typeof s.title === 'string')
        .slice(0, 4)
        .map((s) => ({
          title: String(s.title).trim(),
          year: typeof s.year === 'string' ? s.year.trim() : '',
          mediaType: (validMediaTypes.has(String(s.mediaType)) ? String(s.mediaType) : 'Unknown') as MediaCategory,
          reason: typeof s.reason === 'string' ? s.reason.trim() : '',
        }))
    : [];

  const sources: SourceCitation[] = (posterMatch.verifiedSources || []).filter((s) =>
    isSafeHttpUrl(s.url)
  );
  if (wikiMatchedUrl && isSafeHttpUrl(wikiMatchedUrl) && !sources.some((s) => s.url === wikiMatchedUrl)) {
    sources.push({ title: `${movieTitle} — Wikipedia`, url: wikiMatchedUrl });
  }

  const finalMovieTitle =
    finalStatus === 'identified' && posterMatch.verifiedTitle
      ? posterMatch.verifiedTitle
      : movieTitle;
  const displayTitle =
    finalStatus === 'uncertain' && movieTitle === 'unknown'
      ? 'Movie not identified'
      : finalMovieTitle;

  const accessWarning =
    videoFallbackWarning ||
    (typeof parsed.access_warning === 'string' && parsed.access_warning.trim()) ||
    (!clipMeta?.metadataAccessible && clipMeta?.accessNote ? clipMeta.accessNote : undefined);

  const rating =
    posterMatch.verifiedRating ||
    (normalizeNullableText(parsed.rating) ?? undefined);

  const runtimeOrEpisodes =
    posterMatch.verifiedRuntime ||
    (normalizeNullableText(parsed.runtime_or_episodes) ?? undefined);

  const finalCast =
    posterMatch.verifiedCast && posterMatch.verifiedCast.length > 0
      ? posterMatch.verifiedCast
      : Array.isArray(parsed.cast)
      ? parsed.cast.filter((c): c is string => typeof c === 'string' && c.trim().length > 0).slice(0, 8)
      : [];

  const finalGenres =
    posterMatch.verifiedGenres && posterMatch.verifiedGenres.length > 0
      ? posterMatch.verifiedGenres
      : Array.isArray(parsed.genres)
      ? parsed.genres.filter((g): g is string => typeof g === 'string' && g.trim().length > 0).slice(0, 5)
      : [];

  const finalOverview =
    (posterMatch.verifiedOverview && posterMatch.verifiedOverview.trim()) ||
    (typeof parsed.synopsis === 'string' ? parsed.synopsis.trim() : '');

  const finalLanguage =
    posterMatch.verifiedOriginalLanguage ||
    (normalizeNullableText(parsed.language) ?? undefined);

  const finalDirector =
    posterMatch.verifiedDirectorOrCreator ||
    (normalizeNullableText(parsed.director_or_creator) ?? undefined);

  return {
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    inputMode: mode,
    analysisMethod,
    analysisLabel,
    sourceUrl: validatedUrl,
    platform: clipMeta?.platform,
    querySummary,
    region,
    verdict,
    status: finalStatus,
    confidence: rawConfidence,
    title: displayTitle,
    originalTitle:
      posterMatch.verifiedOriginalTitle ||
      (normalizeNullableText(parsed.original_title) ?? undefined),
    mediaType:
      finalStatus === 'identified' && posterMatch.verifiedMediaType
        ? posterMatch.verifiedMediaType
        : mediaType,
    year: posterMatch.verifiedYear || releaseYear || '',
    season,
    episode,
    runtimeOrEpisodes,
    seasonEpisode,
    sceneTimestamp: verifiedTimestamp ?? undefined,
    sceneTitle: normalizeNullableText(parsed.scene_title) ?? undefined,
    sceneExplanation: sceneDescription,
    matchingEvidence,
    synopsis: finalOverview,
    directorOrCreator: finalDirector,
    cast: finalCast,
    genres: finalGenres,
    language: finalLanguage,
    country: normalizeNullableText(parsed.country) ?? undefined,
    rating,
    contentRating: posterMatch.contentRating,
    soundtrackNote: normalizeNullableText(parsed.soundtrack_note) ?? undefined,
    iconicLine: normalizeNullableText(parsed.iconic_line) ?? undefined,
    trivia: normalizeNullableText(parsed.trivia) ?? undefined,
    posterDataUrl: posterMatch.posterDataUrl,
    posterSource: posterMatch.posterSource,
    officialInfoUrl:
      posterMatch.officialInfoUrl && isSafeHttpUrl(posterMatch.officialInfoUrl)
        ? posterMatch.officialInfoUrl
        : undefined,
    tmdbVerified: Boolean(posterMatch.tmdbVerified),
    whereToWatch,
    alternatives,
    similarTitles,
    sources,
    analyzedFrames,
    accessWarning,
    followUpSuggestions: Array.isArray(parsed.follow_up_suggestions)
      ? parsed.follow_up_suggestions
          .filter((q): q is string => typeof q === 'string' && q.trim().length > 0)
          .slice(0, 3)
      : [],
    strictJson: {
      ...strictJson,
      movie_title: finalStatus === 'identified' ? finalMovieTitle : 'unknown',
    },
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

  const modelsToTry = [PRIMARY_MODEL, FALLBACK_MODEL];
  let lastErr: unknown;

  for (const model of modelsToTry) {
    try {
      const interaction = await withTimeout(
        ai.interactions.create({
          model,
          system_instruction:
            'You are CineTrace, a knowledgeable and accurate film expert. Answer the viewer’s question about this movie/show/scene concisely in 2–4 sentences. Never invent songs, quotes, timestamps, or facts—if something is uncertain, say so honestly.',
          input: `Title: ${title}${year ? ` (${year})` : ''}\nScene context: ${sceneContext || 'General'}\nViewer question: ${question}`,
          generation_config: model === 'gemini-helium' ? { thinking_level: 'low' } : undefined,
          store: false,
        }),
        20_000,
        'Scene answer'
      );

      return {
        answer: interaction.output_text?.trim() || 'Could not answer that question right now.',
        sources: [],
      };
    } catch (err) {
      lastErr = err;
      if (!isRetryableError(err)) throw err;
    }
  }
  throw lastErr;
}

const FEATURED_SEED: Array<{
  id: string;
  title: string;
  year: string;
  category: string;
  mediaType: MediaCategory;
  label: string;
  youtubeId: string;
}> = [
  {
    id: 'interstellar',
    title: 'Interstellar',
    year: '2014',
    category: 'Sci-Fi · Hollywood',
    mediaType: 'Movie',
    label: 'Interstellar (2014) — Official Trailer',
    youtubeId: 'zSWdZVtXT7E',
  },
  {
    id: 'three-idiots',
    title: '3 Idiots',
    year: '2009',
    category: 'Comedy Drama · Bollywood',
    mediaType: 'Movie',
    label: '3 Idiots (2009) — Official Trailer',
    youtubeId: 'xvszmNXdM4w',
  },
  {
    id: 'parasite',
    title: 'Parasite',
    year: '2019',
    category: 'Thriller · Korean Cinema',
    mediaType: 'Movie',
    label: 'Parasite (2019) — Official Trailer',
    youtubeId: '5xH0HfJHsaY',
  },
  {
    id: 'your-name',
    title: 'Your Name',
    year: '2016',
    category: 'Anime · Romance',
    mediaType: 'Anime',
    label: 'Your Name (2016) — Official Trailer',
    youtubeId: 'NooIc3dMncc',
  },
];

let cachedFeatured: { expiresAt: number; items: FeaturedExample[] } | null = null;

async function fetchYoutubeBackdropDataUrl(youtubeId: string): Promise<string | undefined> {
  const candidates = [
    `https://i.ytimg.com/vi/${youtubeId}/maxresdefault.jpg`,
    `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`,
  ];
  for (const url of candidates) {
    try {
      const res = await fetch(url, {
        signal: AbortSignal.timeout(4500),
        headers: { 'User-Agent': 'CineTrace/1.0' },
      });
      if (!res.ok) continue;
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.byteLength < 2000 || buf.byteLength > 2 * 1024 * 1024) continue;
      return `data:image/jpeg;base64,${buf.toString('base64')}`;
    } catch {
      continue;
    }
  }
  return undefined;
}

export async function getFeaturedExamples(): Promise<FeaturedExample[]> {
  if (cachedFeatured && cachedFeatured.expiresAt > Date.now()) {
    return cachedFeatured.items;
  }

  const items = await Promise.all(
    FEATURED_SEED.map(async (seed): Promise<FeaturedExample> => {
      const [posterMatch, backdropDataUrl] = await Promise.all([
        lookupRealMoviePoster(seed.title, seed.year, seed.mediaType),
        fetchYoutubeBackdropDataUrl(seed.youtubeId),
      ]);
      return {
        id: seed.id,
        title: seed.title,
        year: seed.year,
        category: seed.category,
        label: seed.label,
        youtubeUrl: `https://www.youtube.com/watch?v=${seed.youtubeId}`,
        posterUrl: posterMatch.officialInfoUrl,
        posterDataUrl: posterMatch.posterDataUrl,
        backdropDataUrl,
      };
    })
  );

  cachedFeatured = {
    expiresAt: Date.now() + 6 * 60 * 60 * 1000,
    items,
  };
  return items;
}

export { mapUpstreamError };
