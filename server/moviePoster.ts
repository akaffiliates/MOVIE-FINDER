import type { MediaCategory } from '../src/types.ts';
import { verifyWithTmdb } from './tmdb.ts';

export interface RealPosterMatch {
  posterDataUrl?: string;
  posterSource?: string;
  contentRating?: string;
  officialInfoUrl?: string;
  verifiedRating?: string;
  verifiedYear?: string;
  verifiedRuntime?: string;
  verifiedSources?: Array<{ title: string; url: string }>;
  tmdbVerified?: boolean;
  verifiedTitle?: string;
  verifiedOriginalTitle?: string;
  verifiedMediaType?: MediaCategory;
  verifiedOverview?: string;
  verifiedOriginalLanguage?: string;
  verifiedGenres?: string[];
  verifiedCast?: string[];
  verifiedDirectorOrCreator?: string;
}

const FETCH_TIMEOUT_MS = 5500;
const MAX_POSTER_BYTES = 2.5 * 1024 * 1024;

const ALLOWED_POSTER_HOSTS = [
  'image.tmdb.org',
  'mzstatic.com',
  'tvmaze.com',
  'myanimelist.net',
  'wikimedia.org',
  'wikipedia.org',
];

function isAllowedPosterHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return ALLOWED_POSTER_HOSTS.some((suffix) => lower === suffix || lower.endsWith(`.${suffix}`));
}

function normalizeTitle(str: string): string {
  return str
    .toLowerCase()
    .replace(/\(.*?\)/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\b(the|a|an|movie|film|series|season|part)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function titleScore(candidate: string, target: string, candidateYear?: string, targetYear?: string): number {
  const c = normalizeTitle(candidate);
  const t = normalizeTitle(target);
  if (!c || !t) return 0;

  let score = 0;
  if (c === t) {
    score = 100;
  } else if (c.startsWith(t) || t.startsWith(c)) {
    score = 80;
  } else if (c.includes(t) || t.includes(c)) {
    score = 65;
  } else {
    const cWords = new Set(c.split(' '));
    const tWords = t.split(' ').filter(Boolean);
    const matches = tWords.filter((w) => cWords.has(w)).length;
    if (tWords.length > 0 && matches > 0) {
      score = Math.round((matches / Math.max(tWords.length, cWords.size)) * 70);
    }
  }

  const cy = candidateYear ? Number(candidateYear.slice(0, 4)) : NaN;
  const ty = targetYear ? Number(targetYear.slice(0, 4)) : NaN;
  if (!Number.isNaN(cy) && !Number.isNaN(ty)) {
    const diff = Math.abs(cy - ty);
    if (diff === 0) score += 20;
    else if (diff === 1) score += 10;
    else if (diff > 3) score -= 25;
  }

  return score;
}

async function fetchJsonSafe(url: string): Promise<Record<string, unknown> | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'CineTrace/1.0 (https://cinetrace.app)',
        Accept: 'application/json',
      },
    });
    if (!res.ok) return null;
    const text = await res.text();
    if (text.length > 600 * 1024) return null;
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchArrayJsonSafe(url: string): Promise<unknown[] | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'CineTrace/1.0 (https://cinetrace.app)',
        Accept: 'application/json',
      },
    });
    if (!res.ok) return null;
    const text = await res.text();
    if (text.length > 600 * 1024) return null;
    const parsed = JSON.parse(text);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function downloadPosterAsDataUrl(rawUrl: string): Promise<string | undefined> {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' || !isAllowedPosterHost(parsed.hostname)) {
      return undefined;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const res = await fetch(parsed.toString(), {
        signal: controller.signal,
        redirect: 'manual',
        headers: {
          'User-Agent': 'CineTrace/1.0',
          Accept: 'image/jpeg,image/png,image/webp,image/*',
        },
      });
      if (!res.ok) return undefined;
      const contentType = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      if (!['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(contentType)) {
        return undefined;
      }
      const len = Number(res.headers.get('content-length') || 0);
      if (len > MAX_POSTER_BYTES) return undefined;
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.byteLength === 0 || buf.byteLength > MAX_POSTER_BYTES) return undefined;
      const mime = contentType === 'image/jpg' ? 'image/jpeg' : contentType;
      return `data:${mime};base64,${buf.toString('base64')}`;
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return undefined;
  }
}

async function searchItunes(title: string, year: string, isSeries: boolean): Promise<{
  posterUrl?: string;
  source: string;
  contentRating?: string;
  officialInfoUrl?: string;
  verifiedYear?: string;
  verifiedRuntime?: string;
  score: number;
} | null> {
  const entity = isSeries ? 'tvSeason' : 'movie';
  const media = isSeries ? 'tvShow' : 'movie';
  const endpoint = `https://itunes.apple.com/search?term=${encodeURIComponent(
    title
  )}&media=${media}&entity=${entity}&limit=6`;

  const data = await fetchJsonSafe(endpoint);
  const results = Array.isArray(data?.results) ? (data.results as Array<Record<string, unknown>>) : [];
  let best: {
    posterUrl?: string;
    source: string;
    contentRating?: string;
    officialInfoUrl?: string;
    verifiedYear?: string;
    verifiedRuntime?: string;
    score: number;
  } | null = null;

  for (const item of results) {
    const name = String(isSeries ? item.collectionName || item.trackName || '' : item.trackName || '');
    const release = String(item.releaseDate || '');
    const itemYear = release.slice(0, 4);
    const sc = titleScore(name, title, itemYear, year);
    if (sc < 55) continue;

    const art = typeof item.artworkUrl100 === 'string' ? item.artworkUrl100 : '';
    const hdPoster = art ? art.replace(/100x100bb\.(jpg|png|webp)$/i, '600x600bb.$1') : undefined;
    const millis = Number(item.trackTimeMillis || 0);
    let runtime: string | undefined;
    if (!isSeries && millis > 60000) {
      const mins = Math.round(millis / 60000);
      const h = Math.floor(mins / 60);
      const m = mins % 60;
      runtime = h > 0 ? `${h}h ${m}m` : `${m}m`;
    }

    if (!best || sc > best.score) {
      best = {
        posterUrl: hdPoster,
        source: 'Apple TV / iTunes',
        contentRating: typeof item.contentAdvisoryRating === 'string' ? item.contentAdvisoryRating : undefined,
        officialInfoUrl:
          typeof item.trackViewUrl === 'string'
            ? item.trackViewUrl
            : typeof item.collectionViewUrl === 'string'
            ? item.collectionViewUrl
            : undefined,
        verifiedYear: itemYear || undefined,
        verifiedRuntime: runtime,
        score: sc,
      };
    }
  }
  return best;
}

async function searchTvMaze(title: string, year: string): Promise<{
  posterUrl?: string;
  source: string;
  officialInfoUrl?: string;
  verifiedRating?: string;
  verifiedYear?: string;
  score: number;
} | null> {
  const arr = await fetchArrayJsonSafe(`https://api.tvmaze.com/search/shows?q=${encodeURIComponent(title)}`);
  if (!arr) return null;

  let best: {
    posterUrl?: string;
    source: string;
    officialInfoUrl?: string;
    verifiedRating?: string;
    verifiedYear?: string;
    score: number;
  } | null = null;

  for (const row of arr.slice(0, 6)) {
    const show = (row as { show?: Record<string, unknown> })?.show;
    if (!show) continue;
    const name = String(show.name || '');
    const premiered = String(show.premiered || '');
    const itemYear = premiered.slice(0, 4);
    const sc = titleScore(name, title, itemYear, year);
    if (sc < 55) continue;
    const imgObj = show.image as { original?: string; medium?: string } | undefined;
    const posterUrl = imgObj?.original || imgObj?.medium;
    const ratingAvg = (show.rating as { average?: number | null } | undefined)?.average;

    if (!best || sc > best.score) {
      best = {
        posterUrl: typeof posterUrl === 'string' ? posterUrl.replace(/^http:\/\//i, 'https://') : undefined,
        source: 'TVMaze',
        officialInfoUrl: typeof show.url === 'string' ? show.url : undefined,
        verifiedRating: typeof ratingAvg === 'number' ? `${ratingAvg.toFixed(1)}/10 TVMaze` : undefined,
        verifiedYear: itemYear || undefined,
        score: sc,
      };
    }
  }
  return best;
}

async function searchJikanAnime(title: string, year: string): Promise<{
  posterUrl?: string;
  source: string;
  contentRating?: string;
  officialInfoUrl?: string;
  verifiedRating?: string;
  verifiedYear?: string;
  verifiedRuntime?: string;
  score: number;
} | null> {
  const data = await fetchJsonSafe(`https://api.jikan.moe/v4/anime?q=${encodeURIComponent(title)}&limit=4`);
  const list = Array.isArray(data?.data) ? (data.data as Array<Record<string, unknown>>) : [];

  let best: {
    posterUrl?: string;
    source: string;
    contentRating?: string;
    officialInfoUrl?: string;
    verifiedRating?: string;
    verifiedYear?: string;
    verifiedRuntime?: string;
    score: number;
  } | null = null;

  for (const anime of list) {
    const tMain = String(anime.title || '');
    const tEng = String(anime.title_english || '');
    const itemYear = String(anime.year || '');
    const sc = Math.max(titleScore(tMain, title, itemYear, year), titleScore(tEng, title, itemYear, year));
    if (sc < 55) continue;

    const jpg = (anime.images as { jpg?: { large_image_url?: string; image_url?: string } } | undefined)?.jpg;
    const posterUrl = jpg?.large_image_url || jpg?.image_url;
    const malScore = anime.score;
    const episodes = anime.episodes;

    if (!best || sc > best.score) {
      best = {
        posterUrl,
        source: 'MyAnimeList',
        contentRating: typeof anime.rating === 'string' ? anime.rating : undefined,
        officialInfoUrl: typeof anime.url === 'string' ? anime.url : undefined,
        verifiedRating: typeof malScore === 'number' ? `${malScore.toFixed(1)}/10 MAL` : undefined,
        verifiedYear: itemYear || undefined,
        verifiedRuntime: typeof episodes === 'number' && episodes > 0 ? `${episodes} episodes` : undefined,
        score: sc,
      };
    }
  }
  return best;
}

async function searchWikipediaSummary(title: string, year: string, mediaType: MediaCategory): Promise<{
  posterUrl?: string;
  source: string;
  officialInfoUrl?: string;
} | null> {
  const typeHint =
    mediaType === 'Movie'
      ? year
        ? `${title} (${year} film)`
        : `${title} (film)`
      : year
      ? `${title} (${year} TV series)`
      : title;

  const candidates = [typeHint, `${title} (film)`, title];
  for (const slug of candidates) {
    const endpoint = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(
      slug.replace(/\s+/g, '_')
    )}`;
    const data = await fetchJsonSafe(endpoint);
    if (!data || data.type === 'disambiguation') continue;
    const desc = String(data.description || '').toLowerCase();
    const extract = String(data.extract || '').toLowerCase();
    const looksLikeMedia =
      desc.includes('film') ||
      desc.includes('movie') ||
      desc.includes('series') ||
      desc.includes('anime') ||
      desc.includes('drama') ||
      desc.includes('television') ||
      desc.includes('documentary') ||
      extract.includes('film') ||
      extract.includes('television') ||
      extract.includes('anime');

    if (!looksLikeMedia) continue;

    const thumbObj = data.thumbnail as { source?: string } | undefined;
    const origObj = data.originalimage as { source?: string } | undefined;
    const rawImg = origObj?.source || thumbObj?.source;
    const pageUrl = (data.content_urls as { desktop?: { page?: string } } | undefined)?.desktop?.page;
    return {
      posterUrl: typeof rawImg === 'string' ? rawImg : undefined,
      source: 'Wikipedia',
      officialInfoUrl: typeof pageUrl === 'string' ? pageUrl : undefined,
    };
  }
  return null;
}

export async function lookupRealMoviePoster(
  title: string,
  year: string,
  mediaType: MediaCategory
): Promise<RealPosterMatch> {
  if (!title || title.toLowerCase() === 'unknown' || title === 'Unconfirmed Title' || mediaType === 'Unknown') {
    return {};
  }

  const isAnime = mediaType === 'Anime';
  const isSeries = mediaType === 'TV Series' || mediaType === 'K-Drama' || mediaType === 'Web Series';

  try {
    const [tmdbRes, animeRes, tvRes, itunesRes, wikiRes] = await Promise.all([
      verifyWithTmdb(title, year, isSeries || isAnime ? 'series' : 'movie'),
      isAnime ? searchJikanAnime(title, year) : Promise.resolve(null),
      isSeries || isAnime ? searchTvMaze(title, year) : Promise.resolve(null),
      searchItunes(title, year, isSeries),
      searchWikipediaSummary(title, year, mediaType),
    ]);

    const verifiedSources: Array<{ title: string; url: string }> = [];
    const seenUrls = new Set<string>();
    const addSource = (label: string, url?: string) => {
      if (!url || !/^https?:\/\//i.test(url) || seenUrls.has(url)) return;
      seenUrls.add(url);
      verifiedSources.push({ title: label, url });
    };

    if (tmdbRes?.officialUrl) addSource(`${tmdbRes.title} — TMDB`, tmdbRes.officialUrl);
    if (itunesRes?.officialInfoUrl) addSource(`${title} — Apple TV / iTunes`, itunesRes.officialInfoUrl);
    if (tvRes?.officialInfoUrl) addSource(`${title} — TVMaze`, tvRes.officialInfoUrl);
    if (animeRes?.officialInfoUrl) addSource(`${title} — MyAnimeList`, animeRes.officialInfoUrl);
    if (wikiRes?.officialInfoUrl) addSource(`${title} — Wikipedia`, wikiRes.officialInfoUrl);

    if (tmdbRes) {
      const tmdbPosterDataUrl = tmdbRes.posterUrl
        ? await downloadPosterAsDataUrl(tmdbRes.posterUrl)
        : undefined;
      let fallbackPosterDataUrl: string | undefined;
      let fallbackSource: string | undefined;
      if (!tmdbPosterDataUrl) {
        const alt = [animeRes, tvRes, itunesRes]
          .filter((x): x is NonNullable<typeof x> => Boolean(x && x.posterUrl))
          .sort((a, b) => b.score - a.score)[0] ?? (wikiRes?.posterUrl ? wikiRes : null);
        if (alt?.posterUrl) {
          fallbackPosterDataUrl = await downloadPosterAsDataUrl(alt.posterUrl);
          fallbackSource = fallbackPosterDataUrl ? alt.source : undefined;
        }
      }
      return {
        posterDataUrl: tmdbPosterDataUrl || fallbackPosterDataUrl,
        posterSource: tmdbPosterDataUrl ? 'TMDB' : fallbackSource,
        contentRating: itunesRes?.contentRating || animeRes?.contentRating,
        officialInfoUrl: tmdbRes.officialUrl,
        verifiedRating: tmdbRes.rating || tvRes?.verifiedRating || animeRes?.verifiedRating,
        verifiedYear: tmdbRes.year || year,
        verifiedRuntime: tmdbRes.runtimeOrEpisodes || itunesRes?.verifiedRuntime || animeRes?.verifiedRuntime,
        verifiedSources,
        tmdbVerified: true,
        verifiedTitle: tmdbRes.title,
        verifiedOriginalTitle: tmdbRes.originalTitle,
        verifiedMediaType: tmdbRes.mediaType,
        verifiedOverview: tmdbRes.overview,
        verifiedOriginalLanguage: tmdbRes.originalLanguage,
        verifiedGenres: tmdbRes.genres,
        verifiedCast: tmdbRes.cast,
        verifiedDirectorOrCreator: tmdbRes.directorOrCreator,
      };
    }

    const ranked = [animeRes, tvRes, itunesRes]
      .filter((x): x is NonNullable<typeof x> => Boolean(x && x.posterUrl))
      .sort((a, b) => b.score - a.score);

    const chosen: {
      posterUrl?: string;
      source?: string;
      contentRating?: string;
      officialInfoUrl?: string;
      verifiedRating?: string;
      verifiedYear?: string;
      verifiedRuntime?: string;
    } | null = ranked[0] ?? (wikiRes?.posterUrl ? wikiRes : null);

    if (!chosen?.posterUrl) {
      return {
        officialInfoUrl: wikiRes?.officialInfoUrl || itunesRes?.officialInfoUrl || tvRes?.officialInfoUrl || animeRes?.officialInfoUrl,
        contentRating: itunesRes?.contentRating || animeRes?.contentRating,
        verifiedRating: animeRes?.verifiedRating || tvRes?.verifiedRating,
        verifiedSources,
      };
    }

    const posterDataUrl = await downloadPosterAsDataUrl(chosen.posterUrl);
    return {
      posterDataUrl,
      posterSource: posterDataUrl ? chosen.source : undefined,
      contentRating: chosen.contentRating || itunesRes?.contentRating,
      officialInfoUrl:
        chosen.officialInfoUrl ||
        itunesRes?.officialInfoUrl ||
        tvRes?.officialInfoUrl ||
        animeRes?.officialInfoUrl ||
        wikiRes?.officialInfoUrl,
      verifiedRating: chosen.verifiedRating || tvRes?.verifiedRating || animeRes?.verifiedRating,
      verifiedYear: chosen.verifiedYear,
      verifiedRuntime: chosen.verifiedRuntime,
      verifiedSources,
    };
  } catch {
    return {};
  }
}
