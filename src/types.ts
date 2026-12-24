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

export type InputMode = 'url' | 'upload' | 'describe';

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
  accessNote?: string;
}

export interface IdentificationResult {
  id: string;
  createdAt: string;
  inputMode: InputMode;
  sourceUrl?: string;
  platform?: string;
  querySummary: string;
  region: string;
  verdict: MatchVerdict;
  confidence: number;
  title: string;
  originalTitle?: string;
  mediaType: MediaCategory;
  year: string;
  runtimeOrEpisodes?: string;
  seasonEpisode?: string;
  sceneTimestamp?: string;
  sceneTitle?: string;
  sceneExplanation: string;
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
  whereToWatch: StreamingOption[];
  alternatives: AlternativeMatch[];
  similarTitles: SimilarTitle[];
  sources: SourceCitation[];
  analyzedFrames: string[];
  accessWarning?: string;
  followUpSuggestions: string[];
  saved?: boolean;
}

export interface FramePayload {
  mimeType: string;
  data: string;
}

export interface IdentifyRequest {
  mode: InputMode;
  url?: string;
  description?: string;
  hint?: string;
  region?: string;
  frames?: FramePayload[];
  previousTitle?: string;
  refinement?: string;
}

export interface SceneAnswer {
  answer: string;
  sources: SourceCitation[];
}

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
  { id: 'youtube', name: 'YouTube Shorts', domainHint: 'youtube.com / youtu.be' },
  { id: 'tiktok', name: 'TikTok', domainHint: 'tiktok.com / vm.tiktok.com' },
  { id: 'instagram', name: 'Instagram Reels', domainHint: 'instagram.com' },
  { id: 'x', name: 'X (Twitter)', domainHint: 'x.com / twitter.com' },
  { id: 'facebook', name: 'Facebook Watch', domainHint: 'facebook.com / fb.watch' },
  { id: 'reddit', name: 'Reddit', domainHint: 'reddit.com / v.redd.it' },
  { id: 'vimeo', name: 'Vimeo', domainHint: 'vimeo.com' },
  { id: 'dailymotion', name: 'Dailymotion', domainHint: 'dailymotion.com / dai.ly' },
] as const;
