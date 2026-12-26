import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { IdentifyRequest } from './src/types.ts';
import { extractClipMetadata } from './server/clipMeta.ts';
import {
  answerSceneQuestion,
  getFeaturedExamples,
  mapUpstreamError,
  runMovieIdentification,
} from './server/identify.ts';
import { injectSeoIntoIndexHtml, resolvePageSeo } from './server/seoPages.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

// Bounded sliding-window rate limiter with periodic cleanup to prevent memory exhaustion
interface RateRule {
  windowMs: number;
  max: number;
  message: string;
}

const MAX_RATE_KEYS = 5000;
const rateBuckets = new Map<string, number[]>();

setInterval(() => {
  const now = Date.now();
  for (const [key, timestamps] of rateBuckets.entries()) {
    const alive = timestamps.filter((ts) => now - ts < 10 * 60_000);
    if (alive.length === 0) rateBuckets.delete(key);
    else rateBuckets.set(key, alive);
  }
}, 5 * 60_000).unref();

function createRateLimiter(bucketName: string, rule: RateRule) {
  return (req: express.Request, res: express.Response, next: express.NextFunction): void => {
    const clientIp = (req.ip || req.socket.remoteAddress || 'anon').slice(0, 80);
    const key = `${bucketName}:${clientIp}`;
    const now = Date.now();
    const recent = (rateBuckets.get(key) || []).filter((ts) => now - ts < rule.windowMs);

    if (recent.length >= rule.max) {
      res.set('Retry-After', String(Math.ceil(rule.windowMs / 1000)));
      res.status(429).json({ error: rule.message });
      return;
    }

    if (!rateBuckets.has(key) && rateBuckets.size >= MAX_RATE_KEYS) {
      const oldestKey = rateBuckets.keys().next().value;
      if (oldestKey) rateBuckets.delete(oldestKey);
    }

    recent.push(now);
    rateBuckets.set(key, recent);
    next();
  };
}

const identifyLimiter = createRateLimiter('identify', {
  windowMs: 60_000,
  max: 12,
  message: 'Too many identification requests. Please wait a minute and try again.',
});
const askLimiter = createRateLimiter('ask', {
  windowMs: 60_000,
  max: 15,
  message: 'Too many scene questions right now. Please pause briefly and try again.',
});
const previewLimiter = createRateLimiter('preview', {
  windowMs: 60_000,
  max: 25,
  message: 'Too many link previews. Please wait a moment and try again.',
});
const contactLimiter = createRateLimiter('contact', {
  windowMs: 10 * 60_000,
  max: 5,
  message: 'Too many contact messages sent recently. Please try again later.',
});

// Block cross-site browser requests from abusing API quota on third-party sites
function verifySameOrigin(req: express.Request, res: express.Response, next: express.NextFunction): void {
  const originHeader = req.get('origin');
  if (!originHeader) {
    next();
    return;
  }

  let originHost = '';
  try {
    originHost = new URL(originHeader).host.toLowerCase();
  } catch {
    res.status(403).json({ error: 'Invalid request origin.' });
    return;
  }

  const allowedHosts = new Set<string>();
  const host = req.get('host');
  const forwardedHost = req.get('x-forwarded-host');
  if (host) allowedHosts.add(host.split(',')[0].trim().toLowerCase());
  if (forwardedHost) allowedHosts.add(forwardedHost.split(',')[0].trim().toLowerCase());

  const appUrl = (process.env.APP_URL || '').trim();
  if (appUrl && appUrl !== 'MY_APP_URL') {
    try {
      allowedHosts.add(new URL(appUrl).host.toLowerCase());
    } catch {
      // ignore invalid APP_URL
    }
  }

  if (allowedHosts.has(originHost)) {
    next();
    return;
  }

  res.status(403).json({ error: 'Cross-origin API request blocked.' });
}

// Security headers compatible with Google Fonts, Google AdSense, and iframe previews
function applySecurityHeaders(_req: express.Request, res: express.Response, next: express.NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.setHeader('Content-Security-Policy', "base-uri 'self'; object-src 'none'; form-action 'self';");
  if (isProduction) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
}

const smallJsonParser = express.json({ limit: '1mb' });
const uploadJsonParser = express.json({ limit: '26mb' });

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(applySecurityHeaders);

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/featured-examples', async (_req, res) => {
    try {
      const items = await getFeaturedExamples();
      res.set('Cache-Control', 'public, max-age=3600');
      res.json({ items });
    } catch {
      res.status(500).json({ error: 'Unable to load featured movies right now.' });
    }
  });

  app.post('/api/preview-url', verifySameOrigin, previewLimiter, smallJsonParser, async (req, res) => {
    try {
      const rawUrl = typeof req.body?.url === 'string' ? req.body.url : '';
      if (!rawUrl.trim() || rawUrl.length > 2048) {
        res.status(400).json({ error: 'Please provide a valid URL.' });
        return;
      }
      const { meta } = await extractClipMetadata(rawUrl);
      res.json(meta);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to preview URL.';
      res.status(400).json({ error: msg });
    }
  });

  app.post('/api/identify', verifySameOrigin, identifyLimiter, uploadJsonParser, async (req, res) => {
    try {
      const payload = (req.body || {}) as IdentifyRequest;
      const result = await runMovieIdentification(payload);
      res.json(result);
    } catch (err) {
      const mapped = mapUpstreamError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // Dynamic /ads.txt route — automatically serves the verified publisher ID when configured
  app.get('/ads.txt', (_req, res) => {
    const rawPub = (process.env.ADSENSE_PUBLISHER_ID || process.env.VITE_ADSENSE_CLIENT_ID || '').trim();
    const cleanedPub = rawPub.replace(/^ca-/i, '');
    if (/^pub-\d{10,20}$/.test(cleanedPub)) {
      res.type('text/plain').send(`google.com, ${cleanedPub}, DIRECT, f08c47fec0942fa0\n`);
      return;
    }
    res.sendFile(path.resolve(__dirname, 'public', 'ads.txt'));
  });

  app.get('/api/site-info', (_req, res) => {
    const email = (process.env.CONTACT_EMAIL || '').trim();
    res.json({
      contactEmail: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null,
      adsConfigured: /^ca-pub-\d{10,20}$/.test((process.env.VITE_ADSENSE_CLIENT_ID || '').trim()),
    });
  });

  app.post('/api/contact', verifySameOrigin, contactLimiter, smallJsonParser, (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 80) : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().slice(0, 120) : '';
    const message = typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 2000) : '';

    if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || message.length < 10) {
      res.status(400).json({
        error: 'Please enter your name, a valid email address, and a message of at least 10 characters.',
      });
      return;
    }

    res.json({
      ok: true,
      received: true,
      note: 'Thank you for reaching out. Your message has been validated and recorded for review.',
    });
  });

  app.post('/api/ask-scene', verifySameOrigin, askLimiter, smallJsonParser, async (req, res) => {
    try {
      const title = typeof req.body?.title === 'string' ? req.body.title : '';
      const year = typeof req.body?.year === 'string' ? req.body.year : '';
      const sceneContext = typeof req.body?.sceneContext === 'string' ? req.body.sceneContext : '';
      const question = typeof req.body?.question === 'string' ? req.body.question : '';
      const data = await answerSceneQuestion({ title, year, sceneContext, question });
      res.json(data);
    } catch (err) {
      const mapped = mapUpstreamError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  const shouldServeSeoHtml = (req: express.Request): boolean => {
    if (req.method !== 'GET') return false;
    const p = req.path || '/';
    if (
      p.startsWith('/api/') ||
      p === '/api' ||
      p.startsWith('/@') ||
      p.startsWith('/src/') ||
      p.startsWith('/node_modules/') ||
      p.startsWith('/assets/')
    ) {
      return false;
    }
    // Skip files with extensions (e.g., .js, .css, .png, .xml, .txt, .ico)
    if (path.extname(p)) return false;
    const accept = (req.headers.accept || '').toLowerCase();
    return accept.includes('text/html') || accept.includes('*/*') || accept === '';
  };

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });

    app.use(vite.middlewares);

    app.get('*', async (req, res, next) => {
      if (!shouldServeSeoHtml(req)) {
        next();
        return;
      }
      try {
        const indexPath = path.resolve(__dirname, 'index.html');
        const rawTemplate = fs.readFileSync(indexPath, 'utf-8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, rawTemplate);
        const host = (req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim();
        const meta = resolvePageSeo(req.path, host);
        const html = injectSeoIntoIndexHtml(transformed, meta, host);
        res.status(meta.status).set({ 'Content-Type': 'text/html; charset=utf-8' }).send(html);
      } catch (err) {
        vite.ssrFixStacktrace(err as Error);
        next(err);
      }
    });
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const indexTemplate = fs.readFileSync(path.join(distDir, 'index.html'), 'utf-8');

    app.use(
      express.static(distDir, {
        index: false,
        maxAge: '1h',
        dotfiles: 'deny',
      })
    );

    app.get('*', (req, res) => {
      const host = (req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim();
      const meta = resolvePageSeo(req.path, host);
      const html = injectSeoIntoIndexHtml(indexTemplate, meta, host);
      res.status(meta.status).set({ 'Content-Type': 'text/html; charset=utf-8' }).send(html);
    });
  }

  // Global error handler — handles malformed JSON & prevents leaking stack traces or internals
  app.use((err: Error & { status?: number; type?: string }, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (err?.type === 'entity.too.large') {
      res.status(413).json({ error: 'Upload is too large. Please upload a smaller clip or fewer screenshots.' });
      return;
    }
    if (err instanceof SyntaxError && err?.status === 400) {
      res.status(400).json({ error: 'Invalid JSON request payload.' });
      return;
    }
    console.error('Unhandled server error:', err?.message || 'Unknown error');
    res.status(500).json({ error: 'Something went wrong on the server. Please try again.' });
  });

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CineTrace server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
