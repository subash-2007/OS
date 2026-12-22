# PRD v2.0 Gap Analysis — FacultyOS AI

**Classification Legend:**
- **FULLY IMPLEMENTED**: Meets PRD v2.0 requirements end-to-end with real logic.
- **PARTIALLY IMPLEMENTED**: Core models/routes/UI exist, but key PRD capabilities are missing or stubbed.
- **IMPLEMENTED BUT NEEDS IMPROVEMENT**: Works for Phase 1, but diverges from PRD v2.0 architecture or production requirements.
- **NOT IMPLEMENTED**: Absent from codebase.
- **NOT TESTED**: Exists in codebase but lacks automated test coverage in `verifyAll.ts`.

---

## 1. Detailed Feature-by-Feature Gap Matrix

| Feature | Existing Implementation | Status | Missing Components | Required Action |
|---|---|---|---|---|
| **Role-Based Auth & JWT Rotation** | `authController.ts`, `authService.ts`, `auth.ts` middleware, `verifyAll.ts` tests | **FULLY IMPLEMENTED** | Dedicated `ENCRYPTION_KEY` (currently reuses `JWT_ACCESS_SECRET`) | Keep auth as-is; separate `ENCRYPTION_KEY` env var |
| **Department & Teacher Management** | `superAdminController.ts`, `departmentAdminController.ts`, pagination, search, isolation | **FULLY IMPLEMENTED** | None for core CRUD | Preserve existing implementation |
| **Audit Logging (User Actions)** | `AuditLog` model, `recordAuditLog()` utility, Super Admin UI | **FULLY IMPLEMENTED** | Agent-level audit logs (`agent_audit_logs`) | Add `AgentAuditLog` model & orchestrator hooks |
| **Agent 01: Document Intelligence** | `documentService.ts`, `AcademicDocument`, `pdf-parse`, `mammoth`, `xlsx`, SHA-256 dedup | **PARTIALLY IMPLEMENTED** | Real OCR (Tesseract/Gemini Vision), multi-task extraction, async queue, structured category/venue/audience fields | Upgrade to Gemini multimodal/OCR + async BullMQ job + multi-task array output |
| **Agent 02: Email Intelligence (`@sece.ac.in`)** | `Email`, `EmailAccount`, `emailController.ts`, `EmailIntegrationPage.tsx` | **PARTIALLY IMPLEMENTED** | Real Google OAuth 2.0 flow, Gmail API incremental sync (`historyId`), `@sece.ac.in` sender domain verification, attachment forwarding to Agent 01 | Implement Google Workspace OAuth + Gmail API sync + domain/SPF/header validation |
| **Agent 03: Task & Priority Intelligence** | `taskService.ts`, `Task`, `TaskAssignment`, dedup, manual/AI task creation | **IMPLEMENTED BUT NEEDS IMPROVEMENT** | Weighted priority formula (`0.40/0.30/0.20/0.10`), `CRITICAL` tier, configurable weights, overdue detection cron, next-task recommender | Add priority scoring engine, `CRITICAL` enum, overdue scanner job |
| **Agent 04: Calendar & Scheduling** | `calendarService.ts`, `CalendarEntry`, `MyCalendarPage.tsx`, timetable overlap check | **PARTIALLY IMPLEMENTED** | Google Calendar API / Outlook Graph sync, OAuth connection, external event create/update/cancel, alternative slot suggestion | Implement `calendarSyncService` with Google Calendar API + conflict slot suggester |
| **Agent 05: Communication & Reminder** | `reminderService.ts`, `whatsappService.ts`, `NotificationJob` (5/3/1 day), `setInterval` worker | **IMPLEMENTED BUT NEEDS IMPROVEMENT** | BullMQ + Redis persistent queue, `DEADLINE_DAY` & `OVERDUE` scheduling, Email reminder channel, WhatsApp Cloud API approved templates & delivery webhooks | Migrate worker to BullMQ + Redis, add templates, webhooks, email reminders, day-0/overdue |
| **Central AI Orchestrator** | `aiWorkflowService.ts` (`runCentralAIWorkflow`) | **PARTIALLY IMPLEMENTED** | Uses OpenAI instead of Google Gemini; monolithic call instead of 5-agent state machine; no `executionId` tracking or step retry/recovery | Build `OrchestratorService` with `AgentExecution` state machine + Gemini SDK |
| **Human Approval Workflow** | `AWAITING_CLARIFICATION` status on `Task`/`TaskAssignment` | **NOT IMPLEMENTED** | `ApprovalRequest` model, Approve/Edit/Reject endpoints, source & confidence preview, proposed calendar/reminder preview UI | Build `approval_requests` schema, API endpoints, and Teacher Approval UI |
| **AI Chat Assistant** | None | **NOT IMPLEMENTED** | `ChatSession` model, RBAC-filtered RAG/context builder over tasks/emails/docs/calendar, Gemini chat endpoint, Teacher Chat UI | Implement `aiChatService`, `/api/teacher/assistant/*`, and Chat UI |
| **Background Job Queue (BullMQ + Redis)** | `REDIS_URL` in `.env.example`, `setInterval` in `server.ts` | **NOT IMPLEMENTED** | `bullmq` & `ioredis` dependencies, queues for `email-sync`, `doc-process`, `agent-orchestrator`, `reminders`, `calendar-sync` | Add BullMQ queues + worker processes compatible with Render |
| **Analytics & Monitoring** | Basic dashboard counts & `AIProcessingLog` table | **PARTIALLY IMPLEMENTED** | Faculty workload analytics, department completion trends, agent success/latency metrics, notification delivery analytics | Add aggregation endpoints and analytics charts in portals |
| **Real-Time Notifications** | Socket.IO server & client (`user:` and `dept:` rooms), topbar bell | **IMPLEMENTED BUT NEEDS IMPROVEMENT** |Dedicated Notification Center page, real-time agent execution status pushes | Emit Socket.IO events from orchestrator & add Notification Center view |
| **Deployment Config (Vercel + Render)** | `vite.config.ts` proxy only | **NOT IMPLEMENTED** | `vercel.json` (SPA rewrites), `render.yaml` (API + Redis/Worker), CORS multi-origin support | Add `vercel.json`, `render.yaml`, and production env docs |

---

## 2. Verification & Testing Status (`NOT TESTED` Gaps)
- `backend/src/scripts/verifyAll.ts` tests Auth, RBAC, Department Isolation, Academic CRUD, Task Assignment, Circular Versioning, and Document SHA-256 Deduplication.
- **Not Tested:** Real LLM extraction, Email OAuth/Sync, Calendar external sync, WhatsApp Cloud API delivery, Reminder worker execution, and Frontend E2E/unit tests (none exist).
