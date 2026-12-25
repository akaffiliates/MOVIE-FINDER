export type MediaCategory =
  | 'Movie'
  | 'TV Series'
  | 'Anime'
  | 'K-Drama'
  | 'Documentary'
  | 'Short Film'
  | 'Web Series'
  | 'Unknown';

export type MatchVerdict = 'exact' | 'strong' | 'likely' | 'needs_clues';

export type InputMode = 'url' | 'upload';

export type AnalysisMethod =
  | 'video_uri'
  | 'video_upload'
  | 'multi_frame'
  | 'thumbnail_only'
  | 'image_upload'
  | 'text_description'
  | 'unavailable';

export interface StreamingOption {
  platform: string;
  availability: 'Stream' | 'Rent' | 'Buy' | 'Free' | 'Unknown';
  note?: string;
}

export interface AlternativeMatch {
  title: string;
  year: string;
  mediaType: MediaCategory;
  confidence: number;
  reason: string;
}

export interface SimilarTitle {
  title: string;
  year: string;
  mediaType: MediaCategory;
  reason: string;
}

export interface SourceCitation {
  title: string;
  url: string;
}

export interface ClipPreviewMeta {
  url: string;
  platform: string;
  platformId: string;
  title?: string;
  author?: string;
  description?: string;
  thumbnailDataUrl?: string;
  thumbnailFetched: boolean;
  metadataAccessible: boolean;
  supportsDirectVideoAnalysis?: boolean;
  directVideoUrl?: boolean;
  accessNote?: string;
}

export interface StrictCineTraceJson {
  status: 'identified' | 'uncertain';
  movie_title: string;
  release_year: string;
  type: 'movie' | 'series';
  season: number | null;
  episode: number | null;
  confidence: number;
  matching_evidence: string[];
  alternative_matches: Array<{
    movie_title: string;
    release_year: string;
    type: 'movie' | 'series';
    confidence: number;
    reason: string;
  }>;
  scene_description: string;
  timestamp: string | null;
}

export interface FeaturedExample {
  id: string;
  title: string;
  year: string;
  category: string;
  label: string;
  youtubeUrl: string;
  posterUrl?: string;
  posterDataUrl?: string;
  backdropDataUrl?: string;
}

export interface IdentificationResult {
  id: string;
  createdAt: string;
  inputMode: InputMode;
  analysisMethod?: AnalysisMethod;
  analysisLabel?: string;
  sourceUrl?: string;
  platform?: string;
  querySummary: string;
  region: string;
  verdict: MatchVerdict;
  status?: 'identified' | 'uncertain';
  confidence: number;
  title: string;
  originalTitle?: string;
  mediaType: MediaCategory;
  year: string;
  season?: number | null;
  episode?: number | null;
  runtimeOrEpisodes?: string;
  seasonEpisode?: string;
  sceneTimestamp?: string;
  sceneTitle?: string;
  sceneExplanation: string;
  matchingEvidence?: string[];
  synopsis: string;
  directorOrCreator?: string;
  cast: string[];
  genres: string[];
  language?: string;
  country?: string;
  rating?: string;
  contentRating?: string;
  soundtrackNote?: string;
  iconicLine?: string;
  trivia?: string;
  posterDataUrl?: string;
  posterSource?: string;
  officialInfoUrl?: string;
  tmdbVerified?: boolean;
  whereToWatch: StreamingOption[];
  alternatives: AlternativeMatch[];
  similarTitles: SimilarTitle[];
  sources: SourceCitation[];
  analyzedFrames: string[];
  accessWarning?: string;
  followUpSuggestions: string[];
  strictJson?: StrictCineTraceJson;
  saved?: boolean;
}

export interface FramePayload {
  mimeType: string;
  data: string;
  timestamp?: string;
  role?: 'primary' | 'detail';
}

export interface VideoPayload {
  mimeType: string;
  data: string;
  durationSeconds?: number;
}

export interface IdentifyRequest {
  mode: InputMode;
  url?: string;
  description?: string;
  hint?: string;
  region?: string;
  frames?: FramePayload[];
  video?: VideoPayload;
  previousTitle?: string;
  refinement?: string;
  lookupTitle?: string;
  lookupYear?: string;
}

export interface SceneAnswer {
  answer: string;
  sources: SourceCitation[];
}

export type LegalPageId = 'privacy' | 'terms' | 'cookies' | 'about' | 'contact' | 'dmca';

export const SUPPORTED_REGIONS = [
  'India',
  'United States',
  'United Kingdom',
  'Canada',
  'Australia',
  'Japan',
  'South Korea',
  'Global',
] as const;

export const SUPPORTED_PLATFORMS = [
  { id: 'youtube', name: 'YouTube & Shorts', domainHint: 'Full video + audio' },
  { id: 'direct', name: 'Direct MP4 / WebM', domainHint: 'Full video + audio' },
  { id: 'tiktok', name: 'TikTok', domainHint: 'Caption & thumbnail*' },
  { id: 'instagram', name: 'Instagram Reels', domainHint: 'Upload if blocked*' },
  { id: 'x', name: 'X (Twitter)', domainHint: 'Post text & frames' },
  { id: 'facebook', name: 'Facebook Watch', domainHint: 'Upload if blocked*' },
  { id: 'reddit', name: 'Reddit', domainHint: 'Post & comments' },
  { id: 'vimeo', name: 'Vimeo', domainHint: 'Metadata & frame' },
] as const;
