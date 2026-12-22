import http from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { createApp } from './app';
import { connectDatabase, disconnectDatabase } from './config/database';
import { env } from './config/env';
import { closeRedisConnections } from './config/redis';
import { closeQueues } from './queues/queueManager';
import { startReminderWorker } from './services/reminderService';
import { validateEncryptionConfiguration } from './utils/encryption';
import { verifyAccessToken } from './utils/jwt';

async function bootstrap() {
  validateEncryptionConfiguration();
  await connectDatabase();

  const app = createApp();
  const server = http.createServer(app);

  const allowedOrigins = env.frontendUrl
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  const io = new SocketIOServer(server, {
    cors: {
      origin: allowedOrigins.length === 1 ? allowedOrigins[0] : allowedOrigins,
      credentials: true,
    },
  });

  io.use((socket, next) => {
    const token = socket.handshake.auth?.token as string | undefined;
    if (!token) {
      next(new Error('Authentication required'));
      return;
    }
    try {
      const payload = verifyAccessToken(token);
      socket.data.user = payload;
      next();
    } catch {
      next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket) => {
    const user = socket.data.user as { userId: string; departmentId?: string | null };
    if (user?.userId) {
      socket.join(`user:${user.userId}`);
    }
    if (user?.departmentId) {
      socket.join(`dept:${user.departmentId}`);
    }
  });

  app.set('io', io);
  startReminderWorker();

  server.listen(env.port, () => {
    console.log(`[Server] FacultyOS backend running on http://localhost:${env.port}`);
  });

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[Server] Received ${signal}. Shutting down gracefully...`);
    server.close(async () => {
      await closeQueues();
      await closeRedisConnections();
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  console.error('[Server] Fatal startup error:', err);
  process.exit(1);
});
