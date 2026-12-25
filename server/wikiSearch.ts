export interface WikiFilmHit {
  title: string;
  snippet: string;
  year?: string;
  url: string;
}

const WIKI_API = 'https://en.wikipedia.org/w/api.php';
const FETCH_TIMEOUT_MS = 4500;

function stripHtml(input: string): string {
  return input
    .replace(/<[^>]*>/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractYear(text: string): string | undefined {
  const m = text.match(/\b(19\d{2}|20[0-3]\d)\b/);
  return m ? m[1] : undefined;
}

function looksLikeFilmOrSeries(title: string, snippet: string): boolean {
  const combined = `${title} ${snippet}`.toLowerCase();
  return (
    combined.includes('film') ||
    combined.includes('movie') ||
    combined.includes('television series') ||
    combined.includes('tv series') ||
    combined.includes('web series') ||
    combined.includes('miniseries') ||
    combined.includes('anime') ||
    combined.includes('drama') ||
    combined.includes('thriller') ||
    combined.includes('comedy') ||
    combined.includes('directed by') ||
    combined.includes('starring') ||
    combined.includes('netflix') ||
    combined.includes('prime video') ||
    combined.includes('hotstar')
  );
}

async function runWikiQuery(query: string): Promise<WikiFilmHit[]> {
  const q = query.trim();
  if (q.length < 4) return [];

  const params = new URLSearchParams({
    action: 'query',
    list: 'search',
    srsearch: q,
    srlimit: '5',
    srprop: 'snippet',
    format: 'json',
    origin: '*',
  });

  try {
    const res = await fetch(`${WIKI_API}?${params.toString()}`, {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: {
        'User-Agent': 'CineTrace/1.0 (https://cinetrace.app)',
        Accept: 'application/json',
      },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      query?: { search?: Array<{ title?: string; snippet?: string }> };
    };
    const list = data?.query?.search || [];
    const hits: WikiFilmHit[] = [];
    for (const row of list) {
      const rawTitle = typeof row.title === 'string' ? row.title.trim() : '';
      const rawSnippet = typeof row.snippet === 'string' ? stripHtml(row.snippet) : '';
      if (!rawTitle || rawTitle.toLowerCase().startsWith('list of ')) continue;
      if (!looksLikeFilmOrSeries(rawTitle, rawSnippet)) continue;
      hits.push({
        title: rawTitle.replace(/\s*\((?:\d{4}\s+)?(?:film|TV series|web series|miniseries|anime|drama)\)$/i, '').trim(),
        snippet: rawSnippet.slice(0, 260),
        year: extractYear(`${rawTitle} ${rawSnippet}`),
        url: `https://en.wikipedia.org/wiki/${encodeURIComponent(rawTitle.replace(/\s+/g, '_'))}`,
      });
    }
    return hits;
  } catch {
    return [];
  }
}

export async function searchFilmCluesOnWikipedia(params: {
  visibleActors: string[];
  onScreenText: string[];
  dialogueSnippet?: string;
  sceneKeywords: string[];
  extraTitleHint?: string;
}): Promise<WikiFilmHit[]> {
  const queries: string[] = [];

  // 1. Exact dialogue quote search (like Trace OCR/audio matching)
  const quote = (params.dialogueSnippet || '').trim().replace(/[“”"']/g, '');
  if (quote.split(/\s+/).length >= 4 && quote.length <= 140) {
    queries.push(`"${quote.slice(0, 90)}" film OR series`);
  }

  // 2. Meaningful on-screen subtitle / title card OCR
  const textClue = params.onScreenText
    .map((t) => t.trim())
    .filter((t) => t.length >= 6 && t.length <= 90 && !t.startsWith('@'))
    .slice(0, 2)
    .join(' ');
  if (textClue) {
    queries.push(`${textClue} film OR movie OR series`);
  }

  // 3. Actor pairing filmography search
  const actors = params.visibleActors.map((a) => a.trim()).filter((a) => a.length >= 3);
  if (actors.length >= 2) {
    queries.push(`"${actors[0]}" "${actors[1]}" film`);
  } else if (actors.length === 1 && params.sceneKeywords.length > 0) {
    queries.push(`"${actors[0]}" ${params.sceneKeywords.slice(0, 4).join(' ')} film`);
  }

  // 4. Extra hint / caption snippet
  if (params.extraTitleHint && params.extraTitleHint.trim().length >= 4 && queries.length < 3) {
    queries.push(`${params.extraTitleHint.trim().slice(0, 80)} film`);
  }

  const uniqueQueries = Array.from(new Set(queries)).slice(0, 3);
  if (uniqueQueries.length === 0) return [];

  const batches = await Promise.all(uniqueQueries.map((q) => runWikiQuery(q)));
  const seen = new Set<string>();
  const combined: WikiFilmHit[] = [];
  for (const batch of batches) {
    for (const hit of batch) {
      const key = hit.title.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      combined.push(hit);
      if (combined.length >= 6) return combined;
    }
  }
  return combined;
}
