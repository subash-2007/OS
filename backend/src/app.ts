import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { env } from './config/env';
import { errorHandler } from './middleware/errorHandler';
import authRoutes from './routes/authRoutes';
import departmentAdminRoutes from './routes/departmentAdminRoutes';
import notificationRoutes from './routes/notificationRoutes';
import oauthRoutes from './routes/oauthRoutes';
import superAdminRoutes from './routes/superAdminRoutes';
import teacherRoutes from './routes/teacherRoutes';
import webhookRoutes from './routes/webhookRoutes';

export function createApp() {
  const app = express();

  const allowedOrigins = env.frontendUrl
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  app.use(helmet());
  app.use(
    cors({
      origin: allowedOrigins.length === 1 ? allowedOrigins[0] : allowedOrigins,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '5mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());

  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
  });
  app.use('/api', apiLimiter);

  app.get('/api/health', (_req, res) => {
    res.json({
      success: true,
      status: 'OK',
      timezone: env.defaultTimezone,
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/super-admin', superAdminRoutes);
  app.use('/api/department-admin', departmentAdminRoutes);
  app.use('/api/teacher', teacherRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/oauth', oauthRoutes);
  app.use('/api/webhooks', webhookRoutes);

  app.use((_req, res) => {
    res.status(404).json({
      success: false,
      code: 'ROUTE_NOT_FOUND',
      message: 'API endpoint not found',
    });
  });

  app.use(errorHandler);

  return app;
}
