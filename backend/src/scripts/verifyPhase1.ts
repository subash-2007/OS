import assert from 'assert';
import crypto from 'crypto';
import net from 'net';
import mongoose from 'mongoose';
import { Job, Queue, Worker } from 'bullmq';
import { env, parseEnv } from '../config/env';
import { GeminiError, getDefaultGeminiModel, getGeminiClient, isGeminiConfigured } from '../config/gemini';
import { checkRedisHealth, closeRedisConnections, createRedisConnection, isRedisConfigured } from '../config/redis';
import { AgentAuditLog } from '../models/AgentAuditLog';
import { AgentExecution } from '../models/AgentExecution';
import { ApprovalRequest } from '../models/ApprovalRequest';
import { ChatSession } from '../models/ChatSession';
import { ExtractedEntity } from '../models/ExtractedEntity';
import { NotificationLog } from '../models/NotificationLog';
import { SystemConfig } from '../models/SystemConfig';
import { Task } from '../models/Task';
import { closeQueues } from '../queues/queueManager';
import {
  decryptSecret,
  encryptSecret,
  parseEncryptionKey,
  reencryptLegacySecret,
} from '../utils/encryption';

async function isTcpOpen(host: string, port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    socket.setTimeout(1000);
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('timeout', () => {
      socket.destroy();
      resolve(false);
    });
    socket.once('error', () => {
      socket.destroy();
      resolve(false);
    });
    socket.connect(port, host);
  });
}

async function run() {
  let passed = 0;
  let skipped = 0;

  const check = async (name: string, fn: () => Promise<void> | void) => {
    await fn();
    passed++;
    console.log(`  [PASS] ${name}`);
  };

  console.log('[VerifyPhase1] Running Phase 1 Foundation checks...');

  // 1. Environment validation
  await check('Env: Valid parsing & invalid rejection via Zod', () => {
    const valid = parseEnv({
      NODE_ENV: 'test',
      JWT_ACCESS_SECRET: 'a_very_secure_access_secret_12345',
      JWT_REFRESH_SECRET: 'a_very_secure_refresh_secret_12345',
      GEMINI_MODEL: 'gemini-3.5-flash-lite',
    });
    assert.strictEqual(valid.geminiModel, 'gemini-3.5-flash-lite');
    assert.strictEqual(valid.defaultTimezone, 'Asia/Kolkata');

    assert.throws(() =>
      parseEnv({
        NODE_ENV: 'production',
        JWT_ACCESS_SECRET: 'short',
        JWT_REFRESH_SECRET: 'a_very_secure_refresh_secret_12345',
      })
    );

    assert.throws(() =>
      parseEnv({
        NODE_ENV: 'production',
        JWT_ACCESS_SECRET: 'a_very_secure_access_secret_12345',
        JWT_REFRESH_SECRET: 'a_very_secure_refresh_secret_12345',
        ENCRYPTION_KEY: '',
      })
    );
  });

  // 2. Gemini client configuration
  await check('Gemini: Default model & unconfigured guard', () => {
    assert.strictEqual(getDefaultGeminiModel(), 'gemini-3.5-flash-lite');
    if (!isGeminiConfigured()) {
      assert.throws(
        () => getGeminiClient(),
        (err: unknown) => err instanceof GeminiError && err.code === 'GEMINI_NOT_CONFIGURED'
      );
    }
  });

  // 3. Encryption / decryption & invalid key rejection
  await check('Encryption: AES-256-GCM v2 round-trip, invalid key rejection, legacy migration', () => {
    const validHexKey = crypto.randomBytes(32).toString('hex');
    const validBase64Key = crypto.randomBytes(32).toString('base64');

    assert.strictEqual(parseEncryptionKey(validHexKey).length, 32);
    assert.strictEqual(parseEncryptionKey(validBase64Key).length, 32);

    assert.throws(() => parseEncryptionKey('too-short'));
    assert.throws(() => parseEncryptionKey('z'.repeat(64)));

    const cipher = encryptSecret('oauth_refresh_token_xyz', validHexKey);
    assert.ok(cipher.startsWith('v2:'));
    assert.strictEqual(decryptSecret(cipher, validHexKey), 'oauth_refresh_token_xyz');

    const wrongKey = crypto.randomBytes(32).toString('hex');
    assert.throws(() => decryptSecret(cipher, wrongKey));

    // Legacy v1 format must not silently decrypt
    const legacyJwtSecret = 'old-jwt-secret-value';
    const legacyKey = crypto.createHash('sha256').update(legacyJwtSecret).digest();
    const iv = crypto.randomBytes(12);
    const c = crypto.createCipheriv('aes-256-gcm', legacyKey, iv);
    const enc = Buffer.concat([c.update('legacy_token', 'utf8'), c.final()]);
    const tag = c.getAuthTag();
    const legacyPayload = `${iv.toString('hex')}:${tag.toString('hex')}:${enc.toString('hex')}`;

    assert.throws(() => decryptSecret(legacyPayload, validHexKey), /Legacy v1/);

    const migrated = reencryptLegacySecret(legacyPayload, legacyJwtSecret, validHexKey);
    assert.ok(migrated.startsWith('v2:'));
    assert.strictEqual(decryptSecret(migrated, validHexKey), 'legacy_token');
  });

  // 4. Mongoose model schemas & validation
  await check('Models: All 6 new models + extended Task & SystemConfig validate cleanly', () => {
    const oid = new mongoose.Types.ObjectId();

    const exec = new AgentExecution({
      executionId: 'exec-test-1',
      triggerType: 'DOCUMENT',
      sourceId: oid,
      teacherId: oid,
      departmentId: oid,
      idempotencyKey: 'DOCUMENT:test:1',
    });
    assert.strictEqual(exec.validateSync(), undefined);

    const entity = new ExtractedEntity({
      executionId: 'exec-test-1',
      sourceType: 'DOCUMENT',
      sourceId: oid,
      teacherId: oid,
      departmentId: oid,
      title: 'Internal Assessment',
      summary: 'Submit marks',
      confidence: 0.94,
    });
    assert.strictEqual(entity.validateSync(), undefined);

    const approval = new ApprovalRequest({
      executionId: 'exec-test-1',
      extractedEntityId: entity._id,
      teacherId: oid,
      departmentId: oid,
      sourceType: 'DOCUMENT',
      sourceId: oid,
      proposedTask: {
        title: 'Submit Marks',
        priority: 'CRITICAL',
        priorityScore: 88,
      },
      confidence: 0.94,
    });
    assert.strictEqual(approval.validateSync(), undefined);

    const audit = new AgentAuditLog({
      executionId: 'exec-test-1',
      agentName: 'DocumentAgent',
      action: 'EXTRACTED',
      teacherId: oid,
      departmentId: oid,
    });
    assert.strictEqual(audit.validateSync(), undefined);

    const notifLog = new NotificationLog({
      teacherId: oid,
      departmentId: oid,
      channel: 'WHATSAPP',
      status: 'SENT',
    });
    assert.strictEqual(notifLog.validateSync(), undefined);

    const chat = new ChatSession({
      teacherId: oid,
      departmentId: oid,
      title: 'Test Session',
      messages: [{ role: 'user', content: 'What is due today?', citations: [] }],
    });
    assert.strictEqual(chat.validateSync(), undefined);

    const task = new Task({
      title: 'Critical Task',
      priority: 'CRITICAL',
      priorityScore: 92,
      createdBy: oid,
      departmentId: oid,
      overallStatus: 'AWAITING_APPROVAL',
    });
    assert.strictEqual(task.validateSync(), undefined);

    const cfg = new SystemConfig({ key: 'TEST' });
    assert.strictEqual(cfg.priorityWeights.urgency, 0.4);
    assert.strictEqual(cfg.validateSync(), undefined);
  });

  // 5. Live MongoDB checks (if reachable)
  const hasRemoteMongo = Boolean(process.env.MONGODB_URI);
  const mongoOpen = hasRemoteMongo || (await isTcpOpen('127.0.0.1', 27017));
  if (mongoOpen) {
    await mongoose.connect(hasRemoteMongo ? env.mongodbUri : 'mongodb://127.0.0.1:27017/teacher_workflow_db_phase1_test');
    await AgentExecution.syncIndexes();

    await check('MongoDB: AgentExecution creation & idempotencyKey uniqueness', async () => {
      const oid = new mongoose.Types.ObjectId();
      const key = `TEST:${Date.now()}`;
      await AgentExecution.create({
        executionId: `exec-${Date.now()}-1`,
        triggerType: 'MANUAL',
        sourceId: oid,
        teacherId: oid,
        departmentId: oid,
        idempotencyKey: key,
      });

      let dupFailed = false;
      try {
        await AgentExecution.create({
          executionId: `exec-${Date.now()}-2`,
          triggerType: 'MANUAL',
          sourceId: oid,
          teacherId: oid,
          departmentId: oid,
          idempotencyKey: key,
        });
      } catch {
        dupFailed = true;
      }
      assert.strictEqual(dupFailed, true);
      await AgentExecution.deleteMany({ idempotencyKey: key });
    });

    await mongoose.disconnect();
  } else {
    skipped++;
    console.log('  [SKIP] MongoDB live checks (127.0.0.1:27017 not reachable)');
  }

  // 6. Live Redis + BullMQ checks (if reachable)
  const redisOpen = isRedisConfigured();
  if (redisOpen) {
    await check('Redis & BullMQ: Enqueue, retry behavior & graceful shutdown', async () => {
      const health = await checkRedisHealth();
      assert.strictEqual(health.connected, true);

      const testQueueName = `phase1-verify-${Date.now()}`;
      const queue = new Queue(testQueueName, {
        connection: createRedisConnection('verify-queue'),
      });

      let attemptsObserved = 0;
      const worker = new Worker(
        testQueueName,
        async (job: Job) => {
          attemptsObserved++;
          if (job.attemptsMade === 0) {
            throw new Error('Simulated transient failure');
          }
          return { ok: true };
        },
        { connection: createRedisConnection('verify-worker') }
      );

      const completed = new Promise<void>((resolve, reject) => {
        worker.on('completed', () => resolve());
        worker.on('error', reject);
      });

      await queue.add(
        'retry-test',
        { sample: true },
        {
          jobId: 'idempotent-test-1',
          attempts: 2,
          backoff: { type: 'fixed', delay: 100 },
        }
      );

      await completed;
      assert.strictEqual(attemptsObserved, 2);

      await worker.close();
      await queue.obliterate({ force: true });
      await queue.close();
      await closeQueues();
      await closeRedisConnections();
    });
  } else {
    skipped++;
    console.log('  [SKIP] Redis/BullMQ live checks (Redis not configured or 127.0.0.1:6379 not reachable)');
  }

  console.log(`\n[VerifyPhase1] Completed: ${passed} passed, ${skipped} skipped.`);
}

run().catch((err) => {
  console.error('[VerifyPhase1] Failed:', err);
  process.exit(1);
});
