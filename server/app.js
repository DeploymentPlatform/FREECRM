import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { loadUser, csrfGuard, requireAuth, tokenScopeGuard } from './auth.js';
import { errorHandler, HttpError } from './errors.js';
import authRoutes from './routes/auth.js';
import recordRoutes from './routes/records.js';
import taskRoutes from './routes/tasks.js';
import adminRoutes from './routes/admin.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', process.env.TRUST_PROXY === 'true');

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'same-origin');
    next();
  });

  const api = express.Router();
  api.use(express.json({ limit: '10mb' }));
  api.use(loadUser);
  api.use(csrfGuard);
  api.use(tokenScopeGuard);
  api.get('/health', (_req, res) => res.json({ ok: true }));
  api.use(authRoutes);
  api.use(requireAuth);
  api.use(recordRoutes);
  api.use(taskRoutes);
  api.use(adminRoutes);
  api.use((_req, _res, next) => next(new HttpError(404, 'API route not found.')));
  api.use(errorHandler);
  app.use('/api', api);

  // Serve the built web app (npm run build) and fall back to index.html for client routes.
  const dist = path.resolve(import.meta.dirname, '..', 'dist');
  if (fs.existsSync(dist)) {
    app.use(express.static(dist, { index: false, maxAge: '1h' }));
    app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  } else {
    app.get('/', (_req, res) => res.type('text').send('Sahaya CRM API is running. Run "npm run build" to build the web app, or "npm run dev" for development.'));
  }
  return app;
}
