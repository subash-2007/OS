# Redis & BullMQ Architecture — FacultyOS AI v2.0

## 1. Overview
FacultyOS AI separates HTTP request handling (`src/server.ts`) from asynchronous AI and integration execution (`src/worker.ts`) using **BullMQ** backed by **Redis (`ioredis`)**.

## 2. Queues
| Queue Name | Purpose |
|---|---|
| `email-sync` | Incremental Gmail `@sece.ac.in` sync & attachment dispatch |
| `document-intelligence` | Document text/OCR extraction & Gemini structured parsing |
| `agent-orchestrator` | Multi-agent state machine & approval request creation |
| `calendar-sync` | Google Calendar event creation, update, and cancellation |
| `reminder-dispatch` | Scheduled WhatsApp & Email deadline reminders |

## 3. Reliability Guarantees
- **Persistence:** Jobs are stored in Redis and survive API or worker restarts.
- **Idempotency:** `enqueueJob()` sets BullMQ `jobId` to `idempotencyKey`, preventing duplicate job creation for the same source/execution.
- **Retries:** Exponential backoff (`2000ms` base, `5` attempts) on transient network/API errors.
- **Failure Tracking:** `removeOnFail: false` retains failed jobs for inspection and manual retry.
- **Graceful Shutdown:** Both `server.ts` and `worker.ts` listen for `SIGINT`/`SIGTERM`, closing workers, queues, Redis, and MongoDB cleanly.

## 4. Render Deployment Topology
- **Web Service:** `npm run build` -> `npm run start`
- **Background Worker:** `npm run build` -> `npm run start:worker`
- **Managed Redis:** Shared `REDIS_URL` between Web Service and Background Worker.
