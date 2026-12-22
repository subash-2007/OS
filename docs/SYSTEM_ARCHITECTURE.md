# System Architecture — FacultyOS AI v2.0

## 1. Architectural Principles
1. **Preserve Working Core:** Keep the existing Express + TypeScript + Mongoose + React 18 + Vite + Tailwind v4 + Socket.IO architecture intact.
2. **No Unnecessary Microservices:** Run the 5 AI agents, Central Orchestrator, and BullMQ workers inside the Node.js + TypeScript backend (with optional Gemini Multimodal API for OCR/PDFs, avoiding a separate Python service unless heavy local PaddleOCR is explicitly required later).
3. **Strict Tenant & Privacy Isolation:** Every query enforces `departmentId` (for Department Admins) and `teacherId` (for Teachers) at the service/controller layer.
4. **Human-in-the-Loop Gate:** AI extractions never mutate external calendars or trigger external reminders until validated via `ApprovalRequest` (or explicitly auto-approved by high-confidence policy if configured).
5. **Render + Vercel Compatible:** Stateless Express API + persistent BullMQ workers backed by managed MongoDB Atlas & managed Redis (Upstash/Render Redis).

---

## 2. High-Level Architecture

```text
+-----------------------------------------------------------------------+
|                        VERCEL (React 18 + Vite)                       |
|  Super Admin Portal  |  Department Admin Portal  |   Teacher Portal   |
|  (Dashboard, Agents) |  (Teachers, Tasks, Docs)  | (Tasks, Chat, OAuth|
+-----------------------------------+-----------------------------------+
                                    | HTTPS (JWT + Refresh Cookie) / WSS
                                    v
+-----------------------------------------------------------------------+
|                    RENDER (Node.js + Express + TS)                    |
|  Auth Middleware (JWT + RBAC + Dept/Teacher Isolation)                |
|  REST API Gateway (/api/auth, /super-admin, /department-admin,        |
|                    /teacher, /oauth, /webhooks)                       |
|  Socket.IO Server (user:<id>, dept:<id> real-time events)             |
+-----------------------------------+-----------------------------------+
                                    |
                    +---------------+---------------+
                    v                               v
+-----------------------------------+   +-------------------------------+
|     Central AI Orchestrator       |   |     BullMQ + Redis Queues     |
|  - Execution State Machine        |   |  - email-sync                 |
|  - Schema Validation (Zod)        |<->|  - document-intelligence      |
|  - Duplicate & Confidence Gates   |   |  - agent-orchestrator         |
|  - Approval Request Dispatcher    |   |  - calendar-sync              |
+---+-------+-------+-------+-------+   |  - reminder-dispatch          |
    |       |       |       |           +-------------------------------+
    v       v       v       v
[Agent 1] [Agent 2] [Agent 3] [Agent 4] [Agent 5]
Document  Email     Task &    Calendar  Comm &
Intel     Intel     Priority  & Sched   Reminder
    |       |                   |           |
    v       v                   v           v
+-----------------------------------------------------------------------+
|                        External Integrations                          |
|  Google Gemini 2.5 Flash/Pro  |  Gmail API (@sece.ac.in)              |
|  Google Calendar API          |  WhatsApp Business Cloud API v21.0    |
|  Institutional SMTP / Gmail   |  MongoDB Atlas (teacher_workflow_db)  |
+-----------------------------------------------------------------------+
```

---

## 3. Backend Module Structure (`backend/src/`)

- `config/`: `env.ts` (validated Zod env), `database.ts`, `redis.ts` (BullMQ connection), `gemini.ts` (Google GenAI client).
- `models/`: Existing 21 models + 6 new models (`AgentExecution`, `ExtractedEntity`, `ApprovalRequest`, `AgentAuditLog`, `NotificationLog`, `ChatSession`).
- `orchestrator/`:
  - `orchestratorService.ts`: State machine (`QUEUED -> PROCESSING -> AWAITING_APPROVAL -> COMPLETED / FAILED / CANCELLED`), `executionId` tracing, idempotency keys.
- `agents/`:
  - `documentAgent.ts` (Agent 01)
  - `emailAgent.ts` (Agent 02)
  - `taskPriorityAgent.ts` (Agent 03)
  - `calendarAgent.ts` (Agent 04)
  - `communicationAgent.ts` (Agent 05)
- `services/`:
  - `googleOAuthService.ts` (shared Gmail + Google Calendar OAuth 2.0 + token refresh)
  - `aiChatService.ts` (RBAC-scoped natural language assistant)
  - `analyticsService.ts` (faculty workload, department & platform metrics)
  - Existing services (`authService`, `taskService`, `circularService`, `academicService`, `whatsappService`).
- `queues/`:
  - `queueManager.ts` & workers (`emailSyncWorker`, `documentWorker`, `orchestratorWorker`, `reminderWorker`, `calendarSyncWorker`).
- `routes/`: Existing routes + `oauthRoutes.ts` (Google OAuth callback), `webhookRoutes.ts` (WhatsApp delivery status webhook, Gmail Pub/Sub push optional).

---

## 4. Security, Error Handling & Auditability

- **Credential Encryption:** AES-256-GCM using dedicated `ENCRYPTION_KEY` (32-byte hex/base64) for `encryptedAccessToken` and `encryptedRefreshToken`.
- **Prompt Injection Defense:** Untrusted email/document bodies wrapped in `<UNTRUSTED_CONTENT>` delimiters; strict Zod output validation; never auto-execute external actions without `ApprovalRequest` approval.
- **Error Handling & Retries:**
  - Gemini API / Network transient errors: BullMQ exponential backoff (3 attempts: 30s, 2m, 10m).
  - Expired/Revoked OAuth token: Mark `EmailAccount.connectionStatus = 'EXPIRED'`, emit Socket.IO + In-App notification prompting teacher reconnection.
  - Low-confidence extraction (`< mediumConfidenceThreshold`): Route to `ApprovalRequest` with `LOW_CONFIDENCE` flag for manual teacher review.
- **Audit Logging:**
  - User actions -> `audit_logs` (existing).
  - Agent actions & state transitions -> `agent_audit_logs` + `agent_executions`.
