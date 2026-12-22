import { connectDatabase, disconnectDatabase } from './config/database';
import { env } from './config/env';
import { closeRedisConnections } from './config/redis';
import { closeQueues } from './queues/queueManager';
import { startAllWorkers, stopAllWorkers } from './queues/workers';
import { validateEncryptionConfiguration } from './utils/encryption';

async function bootstrapWorker() {
  validateEncryptionConfiguration();
  await connectDatabase();
  startAllWorkers();

  console.log(`[Worker] FacultyOS BullMQ worker process running (env=${env.nodeEnv})`);

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[Worker] Received ${signal}. Shutting down gracefully...`);
    await stopAllWorkers();
    await closeQueues();
    await closeRedisConnections();
    await disconnectDatabase();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

bootstrapWorker().catch((err) => {
  console.error('[Worker] Fatal startup error:', err);
  process.exit(1);
});
