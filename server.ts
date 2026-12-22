import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer, type ViteDevServer } from 'vite';
import { createApiApp } from './server/app.js';

function getArgValue(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && process.argv[idx + 1]) {
    return process.argv[idx + 1];
  }
  const prefixed = process.argv.find((arg) => arg.startsWith(`${flag}=`));
  if (prefixed) {
    return prefixed.slice(flag.length + 1);
  }
  return undefined;
}

const cliPort = getArgValue('--port');
const cliHost = getArgValue('--host');
const PORT = Number(cliPort || process.env.PORT) || 3000;
const HOST = cliHost || '0.0.0.0';
const IS_PROD = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = createApiApp();
  let vite: ViteDevServer | undefined;

  if (!IS_PROD) {
    vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  const server = app.listen(PORT, HOST, () => {
    console.log(`SIM-LAUNDRY server ready at http://localhost:${PORT} (listening on http://${HOST}:${PORT})`);
  });

  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;

  server.on('error', (err) => {
    console.error(`SIM-LAUNDRY server failed to bind ${HOST}:${PORT}:`, err);
    process.exit(1);
  });

  const shutdown = async () => {
    server.close();
    if (vite) {
      await vite.close().catch(() => {});
    }
    process.exit(0);
  };

  process.once('SIGTERM', () => {
    void shutdown();
  });
  process.once('SIGINT', () => {
    void shutdown();
  });
}

startServer().catch((err) => {
  console.error('Failed to start SIM-LAUNDRY server:', err);
  process.exit(1);
});
