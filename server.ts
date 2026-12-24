import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import type { IdentifyRequest } from './src/types.ts';
import { extractClipMetadata } from './server/clipMeta.ts';
import { answerSceneQuestion, mapUpstreamError, runMovieIdentification } from './server/identify.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

// Lightweight per-IP sliding window rate limiter for API routes
const rateBuckets = new Map<string, number[]>();
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 30;

function checkRateLimit(req: express.Request, res: express.Response, next: express.NextFunction): void {
  const key = req.ip || req.socket.remoteAddress || 'anon';
  const now = Date.now();
  const recent = (rateBuckets.get(key) || []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (recent.length >= RATE_MAX_REQUESTS) {
    res.status(429).json({ error: 'Too many requests. Please wait a minute before trying again.' });
    return;
  }
  recent.push(now);
  rateBuckets.set(key, recent);
  next();
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '18mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/preview-url', checkRateLimit, async (req, res) => {
    try {
      const rawUrl = typeof req.body?.url === 'string' ? req.body.url : '';
      if (!rawUrl.trim()) {
        res.status(400).json({ error: 'URL is required.' });
        return;
      }
      const { meta } = await extractClipMetadata(rawUrl);
      res.json(meta);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to preview URL.';
      res.status(400).json({ error: msg });
    }
  });

  app.post('/api/identify', checkRateLimit, async (req, res) => {
    try {
      const payload = (req.body || {}) as IdentifyRequest;
      const result = await runMovieIdentification(payload);
      res.json(result);
    } catch (err) {
      const mapped = mapUpstreamError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/ask-scene', checkRateLimit, async (req, res) => {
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

  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CineTrace server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
