import type { MediaCategory } from '../src/types.ts';

export interface TmdbVerification {
  tmdbId: number;
  title: string;
  originalTitle?: string;
  year: string;
  mediaType: MediaCategory;
  overview?: string;
  originalLanguage?: string;
  genres: string[];
  cast: string[];
  directorOrCreator?: string;
  rating?: string;
  runtimeOrEpisodes?: string;
  posterUrl?: string;
  officialUrl: string;
}

const LANGUAGE_MAP: Record<string, string> = {
  en: 'English',
  hi: 'Hindi',
  ta: 'Tamil',
  te: 'Telugu',
  ml: 'Malayalam',
  kn: 'Kannada',
  bn: 'Bengali',
  mr: 'Marathi',
  pa: 'Punjabi',
  ko: 'Korean',
  ja: 'Japanese',
  zh: 'Chinese',
  fr: 'French',
  es: 'Spanish',
  de: 'German',
  it: 'Italian',
  pt: 'Portuguese',
  ru: 'Russian',
  tr: 'Turkish',
  ar: 'Arabic',
};

function getTmdbAuth(): { headers: Record<string, string>; apiKeyQuery: string } | null {
  const bearer = process.env.TMDB_READ_ACCESS_TOKEN?.trim();
  if (bearer) {
    return {
      headers: { Authorization: `Bearer ${bearer}`, Accept: 'application/json' },
      apiKeyQuery: '',
    };
  }
  const key = process.env.TMDB_API_KEY?.trim();
  if (key) {
    return {
      headers: { Accept: 'application/json' },
      apiKeyQuery: `&api_key=${encodeURIComponent(key)}`,
    };
  }
  return null;
}

function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function verifyWithTmdb(
  title: string,
  year: string,
  typeHint: 'movie' | 'series'
): Promise<TmdbVerification | null> {
  const auth = getTmdbAuth();
  if (!auth || !title || title.toLowerCase() === 'unknown') return null;

  const endpointKind = typeHint === 'series' ? 'tv' : 'movie';
  const yearParam =
    year && /^\d{4}$/.test(year)
      ? endpointKind === 'movie'
        ? `&year=${year}`
        : `&first_air_date_year=${year}`
      : '';

  const searchUrl = `https://api.themoviedb.org/3/search/${endpointKind}?query=${encodeURIComponent(
    title
  )}${yearParam}&include_adult=false&language=en-US&page=1${auth.apiKeyQuery}`;

  try {
    const res = await fetch(searchUrl, {
      headers: auth.headers,
      signal: AbortSignal.timeout(5500),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { results?: Array<Record<string, unknown>> };
    const results = data.results || [];
    if (results.length === 0) return null;

    const targetNorm = normalize(title);
    const targetYear = year ? Number(year.slice(0, 4)) : NaN;

    let best: { item: Record<string, unknown>; score: number } | null = null;
    for (const item of results.slice(0, 6)) {
      const candidateTitle = String(endpointKind === 'movie' ? item.title || '' : item.name || '');
      const candidateOrig = String(
        endpointKind === 'movie' ? item.original_title || '' : item.original_name || ''
      );
      const dateStr = String(
        endpointKind === 'movie' ? item.release_date || '' : item.first_air_date || ''
      );
      const cYear = dateStr ? Number(dateStr.slice(0, 4)) : NaN;

      let score = 0;
      const cn = normalize(candidateTitle);
      const co = normalize(candidateOrig);
      if (cn === targetNorm || co === targetNorm) score = 100;
      else if (cn.includes(targetNorm) || targetNorm.includes(cn)) score = 70;
      else continue;

      if (!Number.isNaN(targetYear) && !Number.isNaN(cYear)) {
        const diff = Math.abs(targetYear - cYear);
        if (diff === 0) score += 25;
        else if (diff === 1) score += 10;
        else if (diff > 3) score -= 30;
      }
      if (!best || score > best.score) best = { item, score };
    }

    if (!best || best.score < 60) return null;

    const id = Number(best.item.id);
    if (!Number.isFinite(id)) return null;

    const detailUrl = `https://api.themoviedb.org/3/${endpointKind}/${id}?append_to_response=credits&language=en-US${auth.apiKeyQuery}`;
    const detailRes = await fetch(detailUrl, {
      headers: auth.headers,
      signal: AbortSignal.timeout(5500),
    });
    if (!detailRes.ok) return null;
    const d = (await detailRes.json()) as Record<string, unknown>;

    const genres = Array.isArray(d.genres)
      ? (d.genres as Array<{ name?: string }>)
          .map((g) => (typeof g?.name === 'string' ? g.name : ''))
          .filter(Boolean)
          .slice(0, 5)
      : [];

    const credits = (d.credits || {}) as {
      cast?: Array<{ name?: string }>;
      crew?: Array<{ name?: string; job?: string }>;
    };
    const cast = Array.isArray(credits.cast)
      ? credits.cast.map((c) => c?.name || '').filter(Boolean).slice(0, 8)
      : [];

    let directorOrCreator: string | undefined;
    if (endpointKind === 'movie' && Array.isArray(credits.crew)) {
      directorOrCreator = credits.crew.find((c) => c?.job === 'Director')?.name;
    } else if (endpointKind === 'tv' && Array.isArray(d.created_by)) {
      const creators = (d.created_by as Array<{ name?: string }>)
        .map((c) => c?.name || '')
        .filter(Boolean);
      if (creators.length) directorOrCreator = creators.slice(0, 2).join(', ');
    }

    const posterPath = typeof d.poster_path === 'string' ? d.poster_path : '';
    const langCode = typeof d.original_language === 'string' ? d.original_language : '';
    const voteAvg = typeof d.vote_average === 'number' && d.vote_average > 0 ? d.vote_average : null;

    let runtimeOrEpisodes: string | undefined;
    if (endpointKind === 'movie' && typeof d.runtime === 'number' && d.runtime > 0) {
      const h = Math.floor(d.runtime / 60);
      const m = d.runtime % 60;
      runtimeOrEpisodes = h > 0 ? `${h}h ${m}m` : `${m}m`;
    } else if (endpointKind === 'tv' && typeof d.number_of_episodes === 'number') {
      const seasons = typeof d.number_of_seasons === 'number' ? `${d.number_of_seasons} seasons · ` : '';
      runtimeOrEpisodes = `${seasons}${d.number_of_episodes} episodes`;
    }

    const verifiedTitle = String(endpointKind === 'movie' ? d.title || title : d.name || title);
    const verifiedOrig = String(
      endpointKind === 'movie' ? d.original_title || '' : d.original_name || ''
    );
    const dateStr = String(
      endpointKind === 'movie' ? d.release_date || '' : d.first_air_date || ''
    );

    const mediaType: MediaCategory =
      endpointKind === 'movie'
        ? genres.includes('Documentary')
          ? 'Documentary'
          : 'Movie'
        : genres.includes('Animation') && langCode === 'ja'
        ? 'Anime'
        : langCode === 'ko'
        ? 'K-Drama'
        : 'TV Series';

    return {
      tmdbId: id,
      title: verifiedTitle,
      originalTitle: verifiedOrig && verifiedOrig !== verifiedTitle ? verifiedOrig : undefined,
      year: dateStr.slice(0, 4) || year,
      mediaType,
      overview: typeof d.overview === 'string' && d.overview.trim() ? d.overview.trim() : undefined,
      originalLanguage: LANGUAGE_MAP[langCode] || (langCode ? langCode.toUpperCase() : undefined),
      genres,
      cast,
      directorOrCreator,
      rating: voteAvg ? `${voteAvg.toFixed(1)}/10 TMDB` : undefined,
      runtimeOrEpisodes,
      posterUrl: posterPath ? `https://image.tmdb.org/t/p/w500${posterPath}` : undefined,
      officialUrl: `https://www.themoviedb.org/${endpointKind}/${id}`,
    };
  } catch {
    return null;
  }
}
