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
  '.tiktokcdn.com',
  '.tiktokcdn-us.com',
  '.tiktokcdn-eu.com',
  '.fbcdn.net',
  '.cdninstagram.com',
];

const MAX_THUMBNAIL_BYTES = 2.5 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 6000;

function isPrivateOrLoopbackHost(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    lower === 'localhost' ||
    lower === '0.0.0.0' ||
    lower === '::1' ||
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
    if (!trimmed) return null;
    const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(withScheme);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    if (isPrivateOrLoopbackHost(parsed.hostname)) return null;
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

function isAllowedThumbnailUrl(rawUrl: string): URL | null {
  const parsed = validateExternalUrl(rawUrl);
  if (!parsed || parsed.protocol !== 'https:') return null;
  const host = parsed.hostname.toLowerCase();
  const ok = ALLOWED_THUMBNAIL_HOST_SUFFIXES.some((suffix) => hostMatchesSuffix(host, suffix));
  return ok ? parsed : null;
}

async function fetchJsonWithTimeout(endpoint: string): Promise<Record<string, unknown> | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(endpoint, {
      signal: controller.signal,
      redirect: 'manual',
      headers: {
        'User-Agent': 'CineTrace/1.0 (+clip-metadata)',
        Accept: 'application/json',
      },
    });
    if (!res.ok) return null;
    const text = await res.text();
    if (text.length > 256 * 1024) return null;
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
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
        'User-Agent': 'CineTrace/1.0',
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
    if (buffer.byteLength === 0 || buffer.byteLength > MAX_THUMBNAIL_BYTES) return null;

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

function stripTags(input: string): string {
  return input
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function extractClipMetadata(rawUrl: string): Promise<{
  meta: ClipPreviewMeta;
  thumbnailFrame: FramePayload | null;
}> {
  const validated = validateExternalUrl(rawUrl);
  if (!validated) {
    throw new Error('Please enter a valid public http or https link.');
  }

  const normalizedUrl = validated.toString();
  const platform = detectPlatform(validated);

  const meta: ClipPreviewMeta = {
    url: normalizedUrl,
    platform: platform.name,
    platformId: platform.id,
    thumbnailFetched: false,
    metadataAccessible: false,
  };

  let thumbnailUrlCandidate: string | null = null;
  let oembedData: Record<string, unknown> | null = null;

  const encoded = encodeURIComponent(normalizedUrl);

  if (platform.id === 'youtube') {
    const ytId = extractYouTubeVideoId(validated);
    oembedData = await fetchJsonWithTimeout(`https://www.youtube.com/oembed?url=${encoded}&format=json`);
    if (ytId) {
      thumbnailUrlCandidate = `https://i.ytimg.com/vi/${ytId}/maxresdefault.jpg`;
    }
  } else if (platform.id === 'tiktok') {
    oembedData = await fetchJsonWithTimeout(`https://www.tiktok.com/oembed?url=${encoded}`);
  } else if (platform.id === 'vimeo') {
    oembedData = await fetchJsonWithTimeout(`https://vimeo.com/api/oembed.json?url=${encoded}`);
  } else if (platform.id === 'dailymotion') {
    oembedData = await fetchJsonWithTimeout(`https://www.dailymotion.com/services/oembed?url=${encoded}`);
  } else if (platform.id === 'x') {
    oembedData = await fetchJsonWithTimeout(`https://publish.twitter.com/oembed?url=${encoded}&omit_script=true`);
  } else if (platform.id === 'reddit') {
    oembedData = await fetchJsonWithTimeout(`https://www.reddit.com/oembed?url=${encoded}`);
  }

  if (oembedData) {
    if (typeof oembedData.title === 'string' && oembedData.title.trim()) {
      meta.title = stripTags(oembedData.title).slice(0, 300);
      meta.metadataAccessible = true;
    }
    if (typeof oembedData.author_name === 'string' && oembedData.author_name.trim()) {
      meta.author = stripTags(oembedData.author_name).slice(0, 120);
      meta.metadataAccessible = true;
    }
    if (typeof oembedData.html === 'string' && !meta.description && (platform.id === 'x' || platform.id === 'reddit')) {
      const cleaned = stripTags(oembedData.html).slice(0, 450);
      if (cleaned) {
        meta.description = cleaned;
        meta.metadataAccessible = true;
      }
    }
    if (typeof oembedData.thumbnail_url === 'string' && oembedData.thumbnail_url.trim()) {
      thumbnailUrlCandidate = oembedData.thumbnail_url.trim();
    }
  }

  let thumbnailFrame: FramePayload | null = null;
  if (thumbnailUrlCandidate) {
    thumbnailFrame = await fetchAllowedThumbnail(thumbnailUrlCandidate);
    if (!thumbnailFrame && platform.id === 'youtube' && thumbnailUrlCandidate.endsWith('/maxresdefault.jpg')) {
      thumbnailFrame = await fetchAllowedThumbnail(
        thumbnailUrlCandidate.replace('/maxresdefault.jpg', '/hqdefault.jpg')
      );
    }
    if (thumbnailFrame) {
      meta.thumbnailFetched = true;
      meta.thumbnailDataUrl = `data:${thumbnailFrame.mimeType};base64,${thumbnailFrame.data}`;
      meta.metadataAccessible = true;
    }
  }

  if (!meta.metadataAccessible) {
    if (platform.id === 'instagram' || platform.id === 'facebook' || platform.id === 'threads') {
      meta.accessNote = `${platform.name} restricts direct preview scraping. CineTrace will search public references for this link—adding a caption hint or screenshot greatly improves accuracy.`;
    } else if (platform.id === 'tiktok') {
      meta.accessNote = `TikTok preview was unavailable for this link. CineTrace will inspect web references—attach a screenshot or short clip if the video is private.`;
    } else {
      meta.accessNote = `Direct preview could not be read for this link. CineTrace will still check web context and search results.`;
    }
  }

  return { meta, thumbnailFrame };
}
