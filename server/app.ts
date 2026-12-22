import express from 'express';
import { apiRouter } from './routes/api.js';

export function createApiApp() {
  const app = express();
  app.set('trust proxy', 1);

  // Security headers compatible with iframe preview and Vercel
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Restore original path when rewritten by Vercel (/api/index?__path=/api/...)
  app.use((req, _res, next) => {
    const rawUrl = req.url || '/';
    if (rawUrl.includes('__path=')) {
      try {
        const parsed = new URL(rawUrl, 'http://localhost');
        const restoredPath = parsed.searchParams.get('__path');
        const isSafeTarget =
          restoredPath &&
          /^\/(api(\/|$)|healthz$)/.test(restoredPath) &&
          !restoredPath.includes('..') &&
          !restoredPath.includes('//') &&
          !restoredPath.includes('\\');
        if (isSafeTarget) {
          parsed.searchParams.delete('__path');
          const qs = parsed.searchParams.toString();
          req.url = qs ? `${restoredPath}?${qs}` : restoredPath;
          req.originalUrl = req.url;
        }
      } catch {
        // Keep original URL if parsing fails
      }
    }
    next();
  });

  app.use(express.json({ limit: '6mb' }));
  app.use(express.urlencoded({ extended: true, limit: '6mb' }));

  // Mount SIM-LAUNDRY REST API
  app.use('/api', apiRouter);

  // Return JSON 404 for unmatched API endpoints
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
  });

  // Health probe
  app.get('/healthz', (_req, res) => {
    res.json({ status: 'ok', service: 'SIM-LAUNDRY SD Islam Al Ikhlas' });
  });

  // Safe JSON error handler for API requests
  app.use((err: Error, req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    if (req.path.startsWith('/api')) {
      console.error('API error:', err.message);
      res.status(500).json({ error: 'Terjadi kesalahan pada server.' });
      return;
    }
    next(err);
  });

  return app;
}
