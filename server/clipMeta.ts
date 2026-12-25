import type { ClipPreviewMeta, FramePayload } from '../src/types.ts';

const ALLOWED_SOCIAL_HOSTS = [
  'youtube.com',
  'youtu.be',
  'tiktok.com',
  'instagram.com',
  'x.com',
  'twitter.com',
  'facebook.com',
  'fb.watch',
  'reddit.com',
  'redd.it',
  'vimeo.com',
  'dailymotion.com',
  'dai.ly',
  'threads.net',
  'pinterest.com',
  'pin.it',
  'bilibili.com',
  'streamable.com',
];

const ALLOWED_THUMBNAIL_HOST_SUFFIXES = [
  'i.ytimg.com',
  'img.youtube.com',
  'i.vimeocdn.com',
  's1.dmcdn.net',
  's2.dmcdn.net',
  'pbs.twimg.com',
  'preview.redd.it',
  'external-preview.redd.it',
  'i.redd.it',
  '.tiktokcdn.com',
  '.tiktokcdn-us.com',
  '.tiktokcdn-eu.com',
  '.fbcdn.net',
  '.fbsbx.com',
  '.cdninstagram.com',
  '.twimg.com',
  '.ytimg.com',
  '.pinimg.com',
  '.dmcdn.net',
  '.vimeocdn.com',
];

const ALLOWED_VIDEO_HOST_SUFFIXES = [
  '.fbcdn.net',
  '.fbsbx.com',
  '.cdninstagram.com',
  '.tiktokcdn.com',
  '.tiktokcdn-us.com',
  '.tiktokcdn-eu.com',
  'video.twimg.com',
  '.twimg.com',
  'v.redd.it',
  '.redd.it',
  '.streamable.com',
  '.vimeocdn.com',
  '.dmcdn.net',
  '.dailymotion.com',
];

const MAX_THUMBNAIL_BYTES = 2.5 * 1024 * 1024;
const MAX_HTML_SLICE_BYTES = 350 * 1024;
const FETCH_TIMEOUT_MS = 6500;
const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const CRAWLER_UA = 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)';

function isPrivateOrLoopbackHost(hostname: string): boolean {
  let lower = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (lower.startsWith('::ffff:')) {
    lower = lower.slice(7);
  }
  if (
    lower === 'localhost' ||
    lower === '0.0.0.0' ||
    lower === '::1' ||
    lower === '::' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }
  const ipv4Match = lower.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    ) {
      return true;
    }
  }
  if (lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80:')) {
    return true;
  }
  return false;
}

function hostMatchesSuffix(hostname: string, target: string): boolean {
  const lower = hostname.toLowerCase();
  if (target.startsWith('.')) {
    return lower.endsWith(target);
  }
  return lower === target || lower.endsWith(`.${target}`);
}

export function validateExternalUrl(rawUrl: string): URL | null {
  try {
    const trimmed = rawUrl.trim();
    if (!trimmed || /\s/.test(trimmed)) return null;
    const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(withScheme);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    const host = parsed.hostname.toLowerCase();
    if (!host.includes('.') || host.startsWith('.') || host.endsWith('.')) return null;
    if (isPrivateOrLoopbackHost(host)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function detectPlatform(url: URL): { id: string; name: string; allowlisted: boolean } {
  const h = url.hostname.toLowerCase();
  if (hostMatchesSuffix(h, 'youtube.com') || hostMatchesSuffix(h, 'youtu.be')) {
    return {
      id: 'youtube',
      name: url.pathname.includes('/shorts/') ? 'YouTube Shorts' : 'YouTube',
      allowlisted: true,
    };
  }
  if (hostMatchesSuffix(h, 'tiktok.com')) {
    return { id: 'tiktok', name: 'TikTok', allowlisted: true };
  }
  if (hostMatchesSuffix(h, 'instagram.com')) {
    return {
      id: 'instagram',
      name: url.pathname.includes('/reel') ? 'Instagram Reels' : 'Instagram',
      allowlisted: true,
    };
  }
  if (hostMatchesSuffix(h, 'x.com') || hostMatchesSuffix(h, 'twitter.com')) {
    return { id: 'x', name: 'X (Twitter)', allowlisted: true };
  }
  if (hostMatchesSuffix(h, 'facebook.com') || hostMatchesSuffix(h, 'fb.watch')) {
    return { id: 'facebook', name: 'Facebook', allowlisted: true };
  }
  if (hostMatchesSuffix(h, 'reddit.com') || hostMatchesSuffix(h, 'redd.it')) {
    return { id: 'reddit', name: 'Reddit', allowlisted: true };
  }
  if (hostMatchesSuffix(h, 'vimeo.com')) {
    return { id: 'vimeo', name: 'Vimeo', allowlisted: true };
  }
  if (hostMatchesSuffix(h, 'dailymotion.com') || hostMatchesSuffix(h, 'dai.ly')) {
    return { id: 'dailymotion', name: 'Dailymotion', allowlisted: true };
  }
  if (hostMatchesSuffix(h, 'threads.net')) {
    return { id: 'threads', name: 'Threads', allowlisted: true };
  }
  if (hostMatchesSuffix(h, 'pinterest.com') || hostMatchesSuffix(h, 'pin.it')) {
    return { id: 'pinterest', name: 'Pinterest', allowlisted: true };
  }
  if (hostMatchesSuffix(h, 'bilibili.com')) {
    return { id: 'bilibili', name: 'Bilibili', allowlisted: true };
  }
  if (hostMatchesSuffix(h, 'streamable.com')) {
    return { id: 'streamable', name: 'Streamable', allowlisted: true };
  }

  const isKnown = ALLOWED_SOCIAL_HOSTS.some((entry) => hostMatchesSuffix(h, entry));
  return {
    id: 'web',
    name: h.replace(/^www\./, ''),
    allowlisted: isKnown,
  };
}

export function extractYouTubeVideoId(url: URL): string | null {
  const host = url.hostname.toLowerCase();
  let candidate: string | null = null;
  if (hostMatchesSuffix(host, 'youtu.be')) {
    candidate = url.pathname.split('/').filter(Boolean)[0] ?? null;
  } else if (hostMatchesSuffix(host, 'youtube.com')) {
    if (url.pathname === '/watch') {
      candidate = url.searchParams.get('v');
    } else {
      const segs = url.pathname.split('/').filter(Boolean);
      if (['shorts', 'embed', 'live', 'v'].includes(segs[0] ?? '') && segs[1]) {
        candidate = segs[1];
      }
    }
  }
  if (candidate && /^[a-zA-Z0-9_-]{11}$/.test(candidate)) {
    return candidate;
  }
  return null;
}

const DIRECT_VIDEO_EXTENSIONS: Array<{ ext: string; mime: string }> = [
  { ext: '.mp4', mime: 'video/mp4' },
  { ext: '.m4v', mime: 'video/mp4' },
  { ext: '.webm', mime: 'video/webm' },
  { ext: '.mov', mime: 'video/quicktime' },
  { ext: '.ogv', mime: 'video/ogg' },
];

export function detectVideoMimeType(url: URL): string | null {
  const pathLower = url.pathname.toLowerCase();
  for (const entry of DIRECT_VIDEO_EXTENSIONS) {
    if (pathLower.endsWith(entry.ext)) return entry.mime;
  }
  return null;
}

export function isDirectVideoUrl(url: URL): boolean {
  return detectVideoMimeType(url) !== null;
}

export async function probeDirectVideoUrl(
  url: URL
): Promise<{ ok: boolean; mimeType?: string; contentLength?: number }> {
  const guessed = detectVideoMimeType(url);
  if (!guessed) return { ok: false };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const res = await fetch(url.toString(), {
      method: 'HEAD',
      redirect: 'manual',
      signal: controller.signal,
      headers: { 'User-Agent': BROWSER_UA },
    });
    if (res.status >= 300 && res.status < 400) {
      return { ok: true, mimeType: guessed };
    }
    if (!res.ok) return { ok: false };
    const ct = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    const len = Number(res.headers.get('content-length') || 0);
    if (ct.startsWith('video/')) {
      return { ok: true, mimeType: ct, contentLength: len || undefined };
    }
    if (ct === 'application/octet-stream' || !ct) {
      return { ok: true, mimeType: guessed, contentLength: len || undefined };
    }
    return { ok: false };
  } catch {
    return { ok: true, mimeType: guessed };
  } finally {
    clearTimeout(timer);
  }
}

function extractTweetId(url: URL): string | null {
  const m = url.pathname.match(/\/status(?:es)?\/(\d{10,22})/);
  return m ? m[1] : null;
}

function extractRedditPostId(url: URL): string | null {
  const m = url.pathname.match(/\/comments\/([a-zA-Z0-9]{5,10})/);
  return m ? m[1] : null;
}

function isAllowedThumbnailUrl(rawUrl: string): URL | null {
  const parsed = validateExternalUrl(rawUrl);
  if (!parsed || parsed.protocol !== 'https:') return null;
  const host = parsed.hostname.toLowerCase();
  const ok = ALLOWED_THUMBNAIL_HOST_SUFFIXES.some((suffix) => hostMatchesSuffix(host, suffix));
  return ok ? parsed : null;
}

function isAllowedPublicVideoUrl(rawUrl: string): { url: string; mimeType: string } | null {
  const parsed = validateExternalUrl(rawUrl);
  if (!parsed || parsed.protocol !== 'https:') return null;
  const host = parsed.hostname.toLowerCase();
  const ok = ALLOWED_VIDEO_HOST_SUFFIXES.some((suffix) => hostMatchesSuffix(host, suffix));
  if (!ok) return null;
  const pathLower = parsed.pathname.toLowerCase();
  const mime = pathLower.endsWith('.webm')
    ? 'video/webm'
    : pathLower.endsWith('.mov')
    ? 'video/quicktime'
    : 'video/mp4';
  return { url: parsed.toString(), mimeType: mime };
}

function extractPublicVideoFromHtml(html: string): { url: string; mimeType: string } | null {
  const rawCandidates = [
    extractMetaTag(html, 'og:video:secure_url'),
    extractMetaTag(html, 'og:video:url'),
    extractMetaTag(html, 'og:video'),
    extractMetaTag(html, 'twitter:player:stream'),
  ].filter((x): x is string => Boolean(x));

  const contentUrlMatches = html.match(/"contentUrl"\s*:\s*"(https?:[^"]+)"/gi) || [];
  for (const m of contentUrlMatches.slice(0, 3)) {
    const val = m.match(/"contentUrl"\s*:\s*"([^"]+)"/i)?.[1];
    if (val) rawCandidates.push(decodeHtmlEntities(val.replace(/\\\//g, '/')));
  }

  const playableMatch = html.match(/"(?:playable_url_quality_hd|playable_url|browser_native_hd_url|browser_native_sd_url)"\s*:\s*"(https?:[^"]+)"/i);
  if (playableMatch?.[1]) {
    rawCandidates.push(decodeHtmlEntities(playableMatch[1].replace(/\\\//g, '/')));
  }

  for (const candidate of rawCandidates) {
    const cleaned = candidate.replace(/\\\//g, '/').trim();
    if (!/\.(mp4|webm|mov)(\?|$)/i.test(cleaned) && !cleaned.includes('video')) continue;
    const allowed = isAllowedPublicVideoUrl(cleaned);
    if (allowed) return allowed;
  }
  return null;
}

function extractInstagramShortcode(url: URL): { kind: 'reel' | 'p' | 'tv'; code: string } | null {
  const m = url.pathname.match(/\/(reel|reels|p|tv)\/([A-Za-z0-9_-]{6,20})/);
  if (!m) return null;
  const kind = m[1] === 'reels' ? 'reel' : (m[1] as 'reel' | 'p' | 'tv');
  return { kind, code: m[2] };
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code < 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 && code < 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/\\u([0-9a-fA-F]{4})/g, (_m, hex) => String.fromCharCode(parseInt(hex, 16)));
}

function stripTags(input: string): string {
  return decodeHtmlEntities(input.replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function extractMetaTag(html: string, key: string): string | undefined {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const patterns = [
    new RegExp(`<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']+)["']`, 'i'),
    new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${escaped}["']`, 'i'),
  ];
  for (const re of patterns) {
    const m = html.match(re);
    if (m?.[1]) {
      const cleaned = decodeHtmlEntities(m[1]).trim();
      if (cleaned) return cleaned;
    }
  }
  return undefined;
}

function extractHashtags(text: string): string[] {
  const found = text.match(/#[\p{L}\p{N}_]{2,40}/gu) || [];
  return Array.from(new Set(found)).slice(0, 15);
}

async function fetchJsonWithTimeout(
  endpoint: string,
  extraHeaders?: Record<string, string>
): Promise<Record<string, unknown> | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(endpoint, {
      signal: controller.signal,
      redirect: 'manual',
      headers: {
        'User-Agent': BROWSER_UA,
        Accept: 'application/json',
        ...extraHeaders,
      },
    });
    if (!res.ok) return null;
    const text = await res.text();
    if (text.length > 512 * 1024) return null;
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchHtmlSliceAllowlisted(url: URL, userAgent: string): Promise<string | null> {
  let current = url;
  for (let hop = 0; hop < 4; hop++) {
    const platform = detectPlatform(current);
    if (!platform.allowlisted) return null;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const res = await fetch(current.toString(), {
        signal: controller.signal,
        redirect: 'manual',
        headers: {
          'User-Agent': userAgent,
          Accept: 'text/html,application/xhtml+xml',
          'Accept-Language': 'en-US,en;q=0.9',
        },
      });
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get('location');
        if (!loc) return null;
        const next = new URL(loc, current);
        if (next.protocol !== 'https:' && next.protocol !== 'http:') return null;
        if (isPrivateOrLoopbackHost(next.hostname)) return null;
        const nextPlatform = detectPlatform(next);
        if (!nextPlatform.allowlisted) return null;
        current = next;
        continue;
      }
      if (!res.ok) return null;
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (!ct.includes('text/html') && !ct.includes('application/xhtml')) return null;

      const reader = res.body?.getReader();
      if (!reader) return null;
      const chunks: Uint8Array[] = [];
      let total = 0;
      while (total < MAX_HTML_SLICE_BYTES) {
        const { value, done } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          total += value.byteLength;
        }
      }
      try {
        await reader.cancel();
      } catch {
        // ignore cancel errors
      }
      return Buffer.concat(chunks).toString('utf8');
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

async function resolveShortSocialRedirect(url: URL, allowedHosts: string[]): Promise<URL> {
  let current = url;
  for (let i = 0; i < 3; i++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    try {
      const res = await fetch(current.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: { 'User-Agent': BROWSER_UA },
      });
      const loc = res.headers.get('location');
      if (!loc || res.status < 300 || res.status >= 400) break;
      const next = new URL(loc, current);
      if (next.protocol !== 'https:' && next.protocol !== 'http:') break;
      if (isPrivateOrLoopbackHost(next.hostname)) break;
      const allowed = allowedHosts.some((h) => hostMatchesSuffix(next.hostname, h));
      if (!allowed) break;
      current = next;
    } catch {
      break;
    } finally {
      clearTimeout(timer);
    }
  }
  return current;
}

async function fetchAllowedThumbnail(rawThumbUrl: string): Promise<FramePayload | null> {
  const validated = isAllowedThumbnailUrl(rawThumbUrl);
  if (!validated) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(validated.toString(), {
      signal: controller.signal,
      redirect: 'manual',
      headers: {
        'User-Agent': BROWSER_UA,
        Accept: 'image/jpeg,image/png,image/webp,image/*',
      },
    });
    if (!res.ok) return null;
    const contentType = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(contentType)) {
      return null;
    }
    const contentLength = Number(res.headers.get('content-length') || 0);
    if (contentLength > MAX_THUMBNAIL_BYTES) return null;

    const buffer = Buffer.from(await res.arrayBuffer());
    // Skip tiny YouTube 120x90 grey placeholder thumbnails (~1097 bytes)
    if (buffer.byteLength < 1600 || buffer.byteLength > MAX_THUMBNAIL_BYTES) return null;

    return {
      mimeType: contentType === 'image/jpg' ? 'image/jpeg' : contentType,
      data: buffer.toString('base64'),
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export interface ExtractedClipBundle {
  meta: ClipPreviewMeta;
  frames: FramePayload[];
  extraClues: string[];
  publicVideoUri?: string;
  publicVideoMime?: string;
}

export async function extractClipMetadata(rawUrl: string): Promise<ExtractedClipBundle> {
  const validated = validateExternalUrl(rawUrl);
  if (!validated) {
    throw new Error('Please enter a valid public http or https link.');
  }

  let workingUrl = validated;
  let platform = detectPlatform(workingUrl);

  // Safely resolve short links & mobile share links for TikTok / Facebook / Instagram / Dailymotion
  if (
    ['vm.tiktok.com', 'vt.tiktok.com'].some((h) => hostMatchesSuffix(workingUrl.hostname, h))
  ) {
    workingUrl = await resolveShortSocialRedirect(workingUrl, ['tiktok.com']);
    platform = detectPlatform(workingUrl);
  } else if (
    hostMatchesSuffix(workingUrl.hostname, 'fb.watch') ||
    (hostMatchesSuffix(workingUrl.hostname, 'facebook.com') &&
      (workingUrl.pathname.includes('/share/') || workingUrl.hostname.startsWith('m.')))
  ) {
    workingUrl = await resolveShortSocialRedirect(workingUrl, ['facebook.com', 'fb.watch']);
    platform = detectPlatform(workingUrl);
  } else if (
    hostMatchesSuffix(workingUrl.hostname, 'instagram.com') &&
    workingUrl.pathname.includes('/share/')
  ) {
    workingUrl = await resolveShortSocialRedirect(workingUrl, ['instagram.com']);
    platform = detectPlatform(workingUrl);
  } else if (hostMatchesSuffix(workingUrl.hostname, 'dai.ly')) {
    workingUrl = await resolveShortSocialRedirect(workingUrl, ['dailymotion.com', 'dai.ly']);
    platform = detectPlatform(workingUrl);
  }

  const normalizedUrl = workingUrl.toString();
  const encoded = encodeURIComponent(normalizedUrl);

  const meta: ClipPreviewMeta = {
    url: normalizedUrl,
    platform: platform.name,
    platformId: platform.id,
    thumbnailFetched: false,
    metadataAccessible: false,
  };

  const frames: FramePayload[] = [];
  const extraClues: string[] = [];
  const thumbCandidates: string[] = [];
  let publicVideoUri: string | undefined;
  let publicVideoMime: string | undefined;

  // ---- DIRECT PUBLIC VIDEO URL (.mp4 / .webm / .mov) ----
  const directMime = detectVideoMimeType(workingUrl);
  if (directMime) {
    const probe = await probeDirectVideoUrl(workingUrl);
    meta.platform = 'Direct Video';
    meta.platformId = 'direct';
    meta.directVideoUrl = true;
    meta.supportsDirectVideoAnalysis = probe.ok;
    if (probe.ok) {
      meta.metadataAccessible = true;
      meta.accessNote = 'Direct public video detected. CineTrace will analyze the full video and audio.';
    } else {
      meta.accessNote =
        'This direct video URL could not be reached or did not return a public video file. Upload the clip directly instead.';
    }
    return { meta, frames, extraClues };
  }

  // ---- YOUTUBE & YOUTUBE SHORTS ----
  if (platform.id === 'youtube') {
    const ytId = extractYouTubeVideoId(workingUrl);
    if (ytId) {
      meta.supportsDirectVideoAnalysis = true;
      meta.url = `https://www.youtube.com/watch?v=${ytId}`;
    }
    const [oembed, watchHtml] = await Promise.all([
      fetchJsonWithTimeout(`https://www.youtube.com/oembed?url=${encoded}&format=json`),
      ytId
        ? fetchHtmlSliceAllowlisted(new URL(`https://www.youtube.com/watch?v=${ytId}`), BROWSER_UA)
        : Promise.resolve(null),
    ]);

    if (oembed) {
      if (typeof oembed.title === 'string' && oembed.title.trim()) {
        meta.title = stripTags(oembed.title).slice(0, 300);
        meta.metadataAccessible = true;
      }
      if (typeof oembed.author_name === 'string' && oembed.author_name.trim()) {
        meta.author = stripTags(oembed.author_name).slice(0, 120);
        meta.metadataAccessible = true;
      }
    }

    if (watchHtml) {
      const ogTitle = extractMetaTag(watchHtml, 'og:title');
      const ogDesc = extractMetaTag(watchHtml, 'og:description');
      const metaDesc = extractMetaTag(watchHtml, 'description');
      const keywords = extractMetaTag(watchHtml, 'keywords');
      const shortDescMatch = watchHtml.match(/"shortDescription"\s*:\s*"((?:\\.|[^"\\])*)"/);

      if (!meta.title && ogTitle) {
        meta.title = ogTitle.replace(/\s*-\s*YouTube$/i, '').slice(0, 300);
        meta.metadataAccessible = true;
      }
      let fullDesc = '';
      if (shortDescMatch?.[1]) {
        try {
          fullDesc = JSON.parse(`"${shortDescMatch[1]}"`) as string;
        } catch {
          fullDesc = decodeHtmlEntities(shortDescMatch[1]);
        }
      }
      const bestDesc = (fullDesc || ogDesc || metaDesc || '').trim();
      if (bestDesc) {
        meta.description = bestDesc.slice(0, 900);
        meta.metadataAccessible = true;
      }
      if (keywords) {
        extraClues.push(`Video keywords/tags: ${keywords.slice(0, 400)}`);
      }
      const tags = extractHashtags(`${meta.title || ''} ${bestDesc}`);
      if (tags.length > 0) {
        extraClues.push(`Hashtags: ${tags.join(' ')}`);
      }
    }

    // Grab up to 5 distinct real video keyframes from YouTube!
    if (ytId) {
      const candidates = [
        `https://i.ytimg.com/vi/${ytId}/maxresdefault.jpg`,
        `https://i.ytimg.com/vi/${ytId}/sddefault.jpg`,
        `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`,
        `https://i.ytimg.com/vi/${ytId}/hq1.jpg`,
        `https://i.ytimg.com/vi/${ytId}/hq2.jpg`,
        `https://i.ytimg.com/vi/${ytId}/hq3.jpg`,
        `https://i.ytimg.com/vi/${ytId}/0.jpg`,
      ];
      const fetched = await Promise.all(candidates.map((u) => fetchAllowedThumbnail(u)));
      const seenSignatures = new Set<string>();
      const pushUnique = (frame: FramePayload | null, label: string) => {
        if (!frame || frames.length >= 5) return;
        const sig = `${frame.data.length}:${frame.data.slice(0, 48)}`;
        if (seenSignatures.has(sig)) return;
        seenSignatures.add(sig);
        frames.push({ ...frame, timestamp: label, role: 'primary' });
      };
      pushUnique(fetched[0] || fetched[1] || fetched[2], 'Cover frame');
      pushUnique(fetched[3], 'Frame ~25%');
      pushUnique(fetched[4], 'Frame ~50%');
      pushUnique(fetched[5], 'Frame ~75%');
      pushUnique(fetched[6], 'Preview frame');
    }
  }

  // ---- TIKTOK ----
  else if (platform.id === 'tiktok') {
    const oembed = await fetchJsonWithTimeout(`https://www.tiktok.com/oembed?url=${encoded}`);
    if (oembed) {
      if (typeof oembed.title === 'string' && oembed.title.trim()) {
        meta.title = stripTags(oembed.title).slice(0, 400);
        meta.description = meta.title;
        meta.metadataAccessible = true;
        const tags = extractHashtags(meta.title);
        if (tags.length) extraClues.push(`Hashtags: ${tags.join(' ')}`);
      }
      if (typeof oembed.author_name === 'string' && oembed.author_name.trim()) {
        meta.author = stripTags(oembed.author_name).slice(0, 120);
        meta.metadataAccessible = true;
      }
      if (typeof oembed.thumbnail_url === 'string' && oembed.thumbnail_url.trim()) {
        thumbCandidates.push(oembed.thumbnail_url.trim());
      }
    }
    if (!meta.metadataAccessible) {
      const html = await fetchHtmlSliceAllowlisted(workingUrl, CRAWLER_UA);
      if (html) {
        const ogTitle = extractMetaTag(html, 'og:title');
        const ogDesc = extractMetaTag(html, 'og:description');
        const ogImage = extractMetaTag(html, 'og:image');
        if (ogTitle) {
          meta.title = ogTitle.slice(0, 300);
          meta.metadataAccessible = true;
        }
        if (ogDesc) {
          meta.description = ogDesc.slice(0, 600);
          meta.metadataAccessible = true;
        }
        if (ogImage) thumbCandidates.push(ogImage);
        if (!publicVideoUri) {
          const foundVid = extractPublicVideoFromHtml(html);
          if (foundVid) {
            publicVideoUri = foundVid.url;
            publicVideoMime = foundVid.mimeType;
            meta.supportsDirectVideoAnalysis = true;
          }
        }
      }
    }
  }

  // ---- X / TWITTER ----
  else if (platform.id === 'x') {
    const tweetId = extractTweetId(workingUrl);
    const [oembed, syndication] = await Promise.all([
      fetchJsonWithTimeout(`https://publish.twitter.com/oembed?url=${encoded}&omit_script=true`),
      tweetId
        ? fetchJsonWithTimeout(`https://cdn.syndication.twimg.com/tweet-result?id=${tweetId}&lang=en`)
        : Promise.resolve(null),
    ]);

    if (syndication) {
      if (typeof syndication.text === 'string' && syndication.text.trim()) {
        meta.description = syndication.text.trim().slice(0, 700);
        meta.title = meta.description.slice(0, 140);
        meta.metadataAccessible = true;
      }
      const userObj = syndication.user as { name?: string; screen_name?: string } | undefined;
      if (userObj?.name) {
        meta.author = userObj.screen_name ? `${userObj.name} (@${userObj.screen_name})` : userObj.name;
      }
      const mediaDetails = Array.isArray(syndication.mediaDetails)
        ? (syndication.mediaDetails as Array<Record<string, unknown>>)
        : [];
      for (const m of mediaDetails.slice(0, 3)) {
        if (typeof m.media_url_https === 'string') {
          thumbCandidates.push(m.media_url_https);
        }
      }
      const videoObj = syndication.video as
        | { poster?: string; variants?: Array<{ type?: string; src?: string }> }
        | undefined;
      if (typeof videoObj?.poster === 'string') {
        thumbCandidates.push(videoObj.poster);
      }
      if (!publicVideoUri && Array.isArray(videoObj?.variants)) {
        const mp4Variant = videoObj.variants
          .filter((v) => v?.type === 'video/mp4' && typeof v.src === 'string')
          .pop();
        if (mp4Variant?.src) {
          const allowed = isAllowedPublicVideoUrl(mp4Variant.src);
          if (allowed) {
            publicVideoUri = allowed.url;
            publicVideoMime = allowed.mimeType;
            meta.supportsDirectVideoAnalysis = true;
          }
        }
      }
    }

    if (oembed) {
      if (!meta.author && typeof oembed.author_name === 'string') {
        meta.author = stripTags(oembed.author_name).slice(0, 120);
      }
      if (!meta.description && typeof oembed.html === 'string') {
        meta.description = stripTags(oembed.html).slice(0, 600);
        meta.title = meta.description.slice(0, 140);
        meta.metadataAccessible = true;
      }
    }
  }

  // ---- REDDIT ----
  else if (platform.id === 'reddit') {
    const postId = extractRedditPostId(workingUrl);
    if (postId) {
      const res = await fetch(`https://www.reddit.com/comments/${postId}.json?limit=8`, {
        headers: { 'User-Agent': 'CineTrace/1.0 (movie clip finder)' },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      }).catch(() => null);

      if (res?.ok) {
        try {
          const json = (await res.json()) as Array<{
            data?: { children?: Array<{ data?: Record<string, unknown> }> };
          }>;
          const post = json?.[0]?.data?.children?.[0]?.data;
          if (post) {
            if (typeof post.title === 'string') {
              meta.title = post.title.slice(0, 300);
              meta.metadataAccessible = true;
            }
            if (typeof post.subreddit_name_prefixed === 'string') {
              meta.author = post.subreddit_name_prefixed;
            }
            if (typeof post.selftext === 'string' && post.selftext.trim()) {
              meta.description = post.selftext.trim().slice(0, 500);
            }
            const thumb = typeof post.thumbnail === 'string' ? post.thumbnail : '';
            if (thumb.startsWith('https://')) thumbCandidates.push(thumb);
            const urlOver = typeof post.url_overridden_by_dest === 'string' ? post.url_overridden_by_dest : '';
            if (/\.(jpg|jpeg|png|webp)(\?|$)/i.test(urlOver)) thumbCandidates.unshift(urlOver);
            const mediaObj = post.secure_media as { reddit_video?: { fallback_url?: string } } | undefined;
            const redditVidUrl = mediaObj?.reddit_video?.fallback_url;
            if (!publicVideoUri && typeof redditVidUrl === 'string') {
              const allowed = isAllowedPublicVideoUrl(redditVidUrl);
              if (allowed) {
                publicVideoUri = allowed.url;
                publicVideoMime = allowed.mimeType;
                meta.supportsDirectVideoAnalysis = true;
              }
            }
          }
          // Top community comments often name the exact movie!
          const comments = (json?.[1]?.data?.children || [])
            .map((c) => (typeof c?.data?.body === 'string' ? c.data.body.trim() : ''))
            .filter((b) => b && b !== '[deleted]' && b !== '[removed]')
            .slice(0, 5);
          if (comments.length > 0) {
            extraClues.push(`Top Reddit comments:\n- ${comments.map((c) => c.slice(0, 220)).join('\n- ')}`);
          }
        } catch {
          // ignore JSON parse issues
        }
      }
    }
    if (!meta.metadataAccessible) {
      const oembed = await fetchJsonWithTimeout(`https://www.reddit.com/oembed?url=${encoded}`);
      if (oembed && typeof oembed.title === 'string') {
        meta.title = stripTags(oembed.title).slice(0, 300);
        meta.metadataAccessible = true;
      }
    }
  }

  // ---- VIMEO / DAILYMOTION ----
  else if (platform.id === 'vimeo') {
    const oembed = await fetchJsonWithTimeout(`https://vimeo.com/api/oembed.json?url=${encoded}`);
    if (oembed) {
      if (typeof oembed.title === 'string') {
        meta.title = stripTags(oembed.title).slice(0, 300);
        meta.metadataAccessible = true;
      }
      if (typeof oembed.description === 'string') {
        meta.description = stripTags(oembed.description).slice(0, 700);
      }
      if (typeof oembed.author_name === 'string') meta.author = stripTags(oembed.author_name);
      if (typeof oembed.thumbnail_url === 'string') thumbCandidates.push(oembed.thumbnail_url);
    }
  } else if (platform.id === 'dailymotion') {
    const oembed = await fetchJsonWithTimeout(`https://www.dailymotion.com/services/oembed?url=${encoded}`);
    if (oembed) {
      if (typeof oembed.title === 'string') {
        meta.title = stripTags(oembed.title).slice(0, 300);
        meta.metadataAccessible = true;
      }
      if (typeof oembed.description === 'string') {
        meta.description = stripTags(oembed.description).slice(0, 700);
      }
      if (typeof oembed.author_name === 'string') meta.author = stripTags(oembed.author_name);
      if (typeof oembed.thumbnail_url === 'string') thumbCandidates.push(oembed.thumbnail_url);
    }
  }

  // ---- INSTAGRAM / FACEBOOK / THREADS / OTHER ALLOWLISTED ----
  else if (platform.allowlisted) {
    // Strip noisy tracking params so OG crawlers hit the clean public post URL
    const cleanUrl = new URL(workingUrl.toString());
    for (const p of ['mibextid', 'rdid', 'share_url', 'igsh', 'igshid', 'fbclid', 'ref']) {
      cleanUrl.searchParams.delete(p);
    }

    const html =
      (await fetchHtmlSliceAllowlisted(cleanUrl, CRAWLER_UA)) ||
      (await fetchHtmlSliceAllowlisted(workingUrl, CRAWLER_UA)) ||
      (await fetchHtmlSliceAllowlisted(cleanUrl, BROWSER_UA));

    if (html) {
      const ogTitle = extractMetaTag(html, 'og:title') || extractMetaTag(html, 'twitter:title');
      const ogDesc = extractMetaTag(html, 'og:description') || extractMetaTag(html, 'twitter:description');
      const metaDesc = extractMetaTag(html, 'description');
      const ogImage =
        extractMetaTag(html, 'og:image') ||
        extractMetaTag(html, 'og:image:secure_url') ||
        extractMetaTag(html, 'twitter:image');
      const htmlTitleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      const htmlTitle = htmlTitleMatch?.[1]
        ? stripTags(htmlTitleMatch[1]).replace(/\s*\|\s*(Facebook|Instagram|Threads).*$/i, '').trim()
        : undefined;

      const looksLikeLoginWall = (text?: string) => {
        if (!text) return true;
        const low = text.toLowerCase().trim();
        if (low.length < 3) return true;
        return (
          low === 'instagram' ||
          low === 'facebook' ||
          low === 'threads' ||
          low === 'watch' ||
          low === 'reels' ||
          low === 'video' ||
          low === 'reel' ||
          low === 'log in' ||
          low === 'log in to facebook' ||
          low === 'log in or sign up to view' ||
          low === 'error' ||
          low === 'page not found' ||
          low.includes('log in or sign up') ||
          low.includes('create an account') ||
          low.includes('see instagram photos and videos') ||
          low.includes('see posts, photos and more on facebook')
        );
      };

      const bestTitle = [ogTitle, htmlTitle].find((t) => t && !looksLikeLoginWall(t));
      if (bestTitle) {
        meta.title = bestTitle.slice(0, 300);
        meta.metadataAccessible = true;
      }
      const bestDesc = [ogDesc, metaDesc].find((d) => d && !looksLikeLoginWall(d));
      if (bestDesc) {
        meta.description = bestDesc.slice(0, 800);
        meta.metadataAccessible = true;
        const tags = extractHashtags(bestDesc);
        if (tags.length) extraClues.push(`Hashtags: ${tags.join(' ')}`);
      }

      // Extract JSON-LD structured captions/titles when available on public posts
      const ldRegex = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
      let ldMatch: RegExpExecArray | null;
      while ((ldMatch = ldRegex.exec(html)) !== null) {
        try {
          const parsedLd = JSON.parse(ldMatch[1].trim()) as Record<string, unknown>;
          const candidates = [parsedLd.name, parsedLd.headline, parsedLd.description, parsedLd.caption];
          for (const c of candidates) {
            if (typeof c === 'string') {
              const cleaned = stripTags(c).slice(0, 400);
              if (cleaned && !looksLikeLoginWall(cleaned)) {
                if (!meta.title) meta.title = cleaned.slice(0, 260);
                else if (!meta.description) meta.description = cleaned;
                else if (!extraClues.some((e) => e.includes(cleaned.slice(0, 40)))) {
                  extraClues.push(`Structured post caption: ${cleaned}`);
                }
                meta.metadataAccessible = true;
              }
            }
          }
        } catch {
          // ignore malformed JSON-LD blocks
        }
      }

      // Extract embedded accessibility_caption hints (public posts sometimes expose actor/scene alt text)
      const altMatches = html.match(/"accessibility_caption"\s*:\s*"((?:\\.|[^"\\]){10,320})"/g) || [];
      for (const raw of altMatches.slice(0, 2)) {
        const valMatch = raw.match(/"accessibility_caption"\s*:\s*"((?:\\.|[^"\\])*)"/);
        if (valMatch?.[1]) {
          const cleaned = decodeHtmlEntities(valMatch[1].replace(/\\"/g, '"').replace(/\\\//g, '/')).trim();
          if (cleaned && !looksLikeLoginWall(cleaned) && !cleaned.toLowerCase().startsWith('no photo description')) {
            extraClues.push(`Image alt text: ${cleaned}`);
          }
        }
      }

      if (ogImage && ogImage.startsWith('https://')) {
        thumbCandidates.push(ogImage);
      }
      if (!publicVideoUri) {
        const foundVid = extractPublicVideoFromHtml(html);
        if (foundVid) {
          publicVideoUri = foundVid.url;
          publicVideoMime = foundVid.mimeType;
          meta.supportsDirectVideoAnalysis = true;
        }
      }
    }

    // Instagram public embed page often exposes the full caption & cover image without login
    if (platform.id === 'instagram' && (!meta.title || thumbCandidates.length === 0)) {
      const igShort = extractInstagramShortcode(cleanUrl);
      if (igShort) {
        const embedHtml = await fetchHtmlSliceAllowlisted(
          new URL(`https://www.instagram.com/${igShort.kind}/${igShort.code}/embed/captioned/`),
          BROWSER_UA
        );
        if (embedHtml) {
          const capMatch = embedHtml.match(/class=["']Caption["'][^>]*>([\s\S]*?)<\/div>/i);
          if (capMatch?.[1]) {
            const capText = stripTags(capMatch[1]).slice(0, 600);
            if (capText && !meta.description) {
              meta.description = capText;
              if (!meta.title) meta.title = capText.slice(0, 180);
              meta.metadataAccessible = true;
              const tags = extractHashtags(capText);
              if (tags.length) extraClues.push(`Hashtags: ${tags.join(' ')}`);
            }
          }
          const imgMatch = embedHtml.match(/class=["']EmbeddedMediaImage["'][^>]+src=["']([^"']+)["']/i);
          if (imgMatch?.[1]) {
            const cover = decodeHtmlEntities(imgMatch[1]);
            if (cover.startsWith('https://')) thumbCandidates.unshift(cover);
          }
        }
      }
    }
  }

  // Fetch any discovered thumbnails from allowlisted CDNs
  if (thumbCandidates.length > 0 && frames.length < 4) {
    const uniqueThumbs = Array.from(new Set(thumbCandidates)).slice(0, 4);
    const downloaded = await Promise.all(uniqueThumbs.map((u) => fetchAllowedThumbnail(u)));
    for (const f of downloaded) {
      if (f && frames.length < 4) frames.push(f);
    }
  }

  if (frames.length > 0) {
    meta.thumbnailFetched = true;
    meta.thumbnailDataUrl = `data:${frames[0].mimeType};base64,${frames[0].data}`;
    meta.metadataAccessible = true;
  }

  if (!meta.metadataAccessible && !meta.supportsDirectVideoAnalysis) {
    if (platform.id === 'instagram' || platform.id === 'facebook' || platform.id === 'threads') {
      meta.accessNote = `${platform.name} blocks automated video access and requires login. Please download the clip or upload a short screen-recording / screenshots below for accurate identification.`;
    } else if (platform.id === 'tiktok') {
      meta.accessNote = `TikTok did not allow direct video access (it may be private, region-locked, or login-walled). Please upload the video clip or screenshots below instead.`;
    } else {
      meta.accessNote = `Direct video access is unavailable for this link. Upload the video file or screenshots below for accurate identification.`;
    }
  }

  return { meta, frames, extraClues, publicVideoUri, publicVideoMime };
}
