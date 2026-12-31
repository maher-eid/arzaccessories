import express from 'express';
import path from 'node:path';
import { existsSync } from 'node:fs';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import { helmetMiddleware, corsMiddleware, apiLimiter } from './middleware/security.js';
import { csrfProtection } from './middleware/csrf.js';
import { requestLogger } from './middleware/requestLogger.js';
import { notFoundHandler, errorHandler } from './middleware/errorHandler.js';
import apiRoutes from './routes/index.js';
import { imageStorage } from './services/imageStorage.service.js';

const frontendDistPath = path.resolve(env.backendRoot, '..', 'frontend', 'dist');
const frontendIndexPath = path.join(frontendDistPath, 'index.html');

export function createApp() {
  const app = express();

  // Required behind Hostinger / reverse proxies for accurate req.ip and rate limiting
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(helmetMiddleware);
  app.use(corsMiddleware);
  app.use(requestLogger);

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));
  app.use(cookieParser(env.COOKIE_SECRET));

  app.use('/api/admin', csrfProtection);

  // Static uploads directory with strict content-type sniffing protection
  app.use(
    '/uploads',
    express.static(env.uploadPath, {
      dotfiles: 'ignore',
      index: false,
      setHeaders: (res) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Security-Policy', "default-src 'none'");
      },
    })
  );

  app.use('/api', apiLimiter, apiRoutes);
  app.use('/api', notFoundHandler);
  app.get('/uploads/:category/:filename', (req, res, next) => {
    const publicUrl = imageStorage.getLegacyImagePublicUrl(
      req.params.category,
      req.params.filename
    );
    if (!publicUrl) {
      return next();
    }
    return res.redirect(302, publicUrl);
  });
  app.use('/uploads', notFoundHandler);

  if (existsSync(frontendIndexPath)) {
    app.use(express.static(frontendDistPath));
    app.get('*', (req, res, next) => {
      if (path.extname(req.path)) {
        return next();
      }

      return res.sendFile(frontendIndexPath, (error) => {
        if (error) {
          next(error);
        }
      });
    });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
