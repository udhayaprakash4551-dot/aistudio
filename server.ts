import path from 'path';
import express from 'express';
import { serverEnv } from './server/config/env.ts';
import { ensureUploadDirectory } from './server/config/storage.ts';
import {
  apiNotFoundHandler,
  errorHandler,
} from './server/middleware/errorHandler.ts';
import { apiRouter } from './server/routes/index.ts';

async function startServer(): Promise<void> {
  ensureUploadDirectory();

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '4mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));

  app.use('/api', apiRouter);
  app.use('/api', apiNotFoundHandler);

  if (!serverEnv.isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.use(errorHandler);

  const httpServer = app.listen(serverEnv.port, '0.0.0.0', () => {
    console.log(
      `Knowly AI server listening on http://0.0.0.0:${serverEnv.port} (${serverEnv.nodeEnv})`
    );
  });

  // Prevent intermittent 502 / ECONNRESET races behind reverse proxies
  httpServer.keepAliveTimeout = 65_000;
  httpServer.headersTimeout = 66_000;
  httpServer.requestTimeout = 120_000;
}

startServer().catch((error) => {
  console.error('Failed to start Knowly AI server:', error);
  process.exit(1);
});
