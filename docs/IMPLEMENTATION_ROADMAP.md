# Dependency-Based Implementation Roadmap — FacultyOS AI v2.0

---

## Phase 1: Foundation Hardening, Gemini SDK & BullMQ Infrastructure (Prerequisites)
- **Features:** Replace OpenAI fetch with official `@google/genai` (Gemini 2.5 Flash); add dedicated `ENCRYPTION_KEY`; set up `bullmq` + `ioredis` queues & workers; add `AgentExecution`, `ExtractedEntity`, `ApprovalRequest`, `AgentAuditLog`, `NotificationLog`, `ChatSession` models.
- **Files to Create:** `backend/src/config/gemini.ts`, `backend/src/config/redis.ts`, `backend/src/queues/queueManager.ts`, 6 new Mongoose models.
- **Files to Modify:** `backend/src/config/env.ts`, `backend/src/utils/encryption.ts`, `backend/src/models/Task.ts`, `backend/src/models/SystemConfig.ts`.
- **Testing:** Unit tests for encryption key isolation, Gemini JSON schema parsing, BullMQ job enqueue/process.
- **Completion Criteria:** Gemini API responds with validated JSON; BullMQ workers process test jobs cleanly with Redis.

## Phase 2: Central Orchestrator & Human Approval Workflow
- **Features:** `OrchestratorService` state machine with `executionId` & idempotency; `ApprovalRequest` API (`list`, `approve`, `edit`, `reject`); Teacher Approval UI modal/panel with source preview, confidence score, and proposed calendar/reminder preview.
- **Files to Create:** `backend/src/orchestrator/orchestratorService.ts`, `backend/src/controllers/approvalController.ts`, `frontend/src/pages/teacher/ApprovalRequestsPanel.tsx`.
- **Files to Modify:** `backend/src/routes/teacherRoutes.ts`, `frontend/src/pages/teacher/TeacherTasksPage.tsx`.
- **Testing:** Integration tests for `QUEUED -> AWAITING_APPROVAL -> APPROVED/REJECTED` transitions.
- **Completion Criteria:** No AI-extracted task mutates calendars or schedules reminders until approved by the teacher.

## Phase 3: Agent 01 — Document Intelligence & OCR Upgrade
- **Features:** Gemini Multimodal OCR for scanned PDFs and images (`.png`, `.jpg`, `.jpeg`); multi-task extraction from a single circular/document; async BullMQ `document-intelligence` queue; Socket.IO progress push.
- **Files to Create:** `backend/src/agents/documentAgent.ts`, `backend/src/queues/workers/documentWorker.ts`.
- **Files to Modify:** `backend/src/services/documentService.ts`, `backend/src/controllers/circularDocumentController.ts`, `frontend/src/pages/teacher/DocumentIntelligencePage.tsx`.
- **Testing:** Scanned image OCR test, multi-task circular PDF test, SHA-256 duplicate test.
- **Completion Criteria:** Uploaded scanned PDFs/images extract text + multiple tasks asynchronously and create `ApprovalRequest`s.

## Phase 4: Agent 02 — Institutional Email Intelligence (`@sece.ac.in` Google Workspace)
- **Features:** Real Google OAuth 2.0 flow (`googleapis`); `@sece.ac.in` domain & SPF/DKIM header verification; incremental Gmail sync via `historyId`; email classification; forwarding attachments to Agent 01.
- **Files to Create:** `backend/src/services/googleOAuthService.ts`, `backend/src/agents/emailAgent.ts`, `backend/src/routes/oauthRoutes.ts`, `backend/src/queues/workers/emailSyncWorker.ts`.
- **Files to Modify:** `backend/src/services/emailService.ts`, `backend/src/controllers/emailController.ts`, `frontend/src/pages/teacher/EmailIntegrationPage.tsx`.
- **Testing:** OAuth callback test, `@sece.ac.in` filter test, duplicate `providerMessageId` test, attachment handoff test.
- **Completion Criteria:** Teacher connects `@sece.ac.in` Gmail via OAuth; incremental sync extracts academic emails and queues approvals.

## Phase 5: Agent 03 — Task & Priority Scoring Engine
- **Features:** Weighted priority formula (`0.40/0.30/0.20/0.10`), `CRITICAL` tier, configurable weights in `SystemConfig`, daily overdue detection BullMQ cron, "Recommended Next Task" endpoint.
- **Files to Create:** `backend/src/agents/taskPriorityAgent.ts`.
- **Files to Modify:** `backend/src/services/taskService.ts`, `backend/src/controllers/teacherController.ts`, `frontend/src/pages/super-admin/AIIntegrationsPage.tsx`.
- **Testing:** Priority formula boundary tests, overdue transition test.
- **Completion Criteria:** Tasks receive 0–100 priority scores and `CRITICAL/HIGH/MEDIUM/LOW` badges.

## Phase 6: Agent 04 — Calendar & Scheduling Sync (Google Calendar)
- **Features:** Google Calendar API (`events.insert/patch/delete`, `freebusy.query`); all-day deadline handling; conflict detection + alternative slot suggestions; idempotent `externalEventId` tracking.
- **Files to Create:** `backend/src/agents/calendarAgent.ts`, `backend/src/queues/workers/calendarSyncWorker.ts`.
- **Files to Modify:** `backend/src/services/calendarService.ts`, `backend/src/models/CalendarEntry.ts`, `frontend/src/pages/teacher/MyCalendarPage.tsx`.
- **Testing:** Event sync, date-only all-day test, overlap conflict + slot suggestion test.
- **Completion Criteria:** Approved tasks/events sync to Google Calendar with conflict warnings.

## Phase 7: Agent 05 — Communication & Reminder Engine (WhatsApp + Email)
- **Features:** Migrate `setInterval` to BullMQ delayed/repeatable jobs; add `DEADLINE_DAY` & `OVERDUE` schedules; WhatsApp approved templates (`type: 'template'`); Meta delivery webhook (`/api/webhooks/whatsapp`); outbound Email reminders; auto-cancel on completion.
- **Files to Create:** `backend/src/agents/communicationAgent.ts`, `backend/src/services/mailDeliveryService.ts`, `backend/src/routes/webhookRoutes.ts`, `backend/src/queues/workers/reminderWorker.ts`.
- **Files to Modify:** `backend/src/services/reminderService.ts`, `backend/src/services/whatsappService.ts`.
- **Testing:** 5/3/1/0/overdue scheduling, auto-cancel on completion, webhook status update.
- **Completion Criteria:** Persistent reminders deliver via WhatsApp templates + Email and track delivery status.

## Phase 8: AI Chat Assistant, Analytics & Monitoring
- **Features:** RBAC-scoped Gemini AI Chat Assistant (`ChatSession`); Super Admin Agent Execution Monitor & Platform Analytics; Department Admin Analytics & Agent Activity; Teacher Notification Center.
- **Files to Create:** `backend/src/services/aiChatService.ts`, `backend/src/services/analyticsService.ts`, `frontend/src/pages/teacher/AIAssistantPage.tsx`, `frontend/src/pages/super-admin/AgentMonitorPage.tsx`.
- **Testing:** Cross-teacher/cross-department isolation tests on AI Chat queries.
- **Completion Criteria:** Teachers query their own data in natural language; Admins monitor all 5 agents.

## Phase 9: Production Hardening & Vercel + Render Deployment
- **Features:** `vercel.json` (SPA rewrites), `render.yaml` (Web Service + Background Worker + Redis), production env validation, full `verifyAll.ts` regression suite + frontend build check.
- **Files to Create:** `vercel.json`, `render.yaml`.
- **Completion Criteria:** Clean `tsc --noEmit`, `vite build`, and passing integration test suite on staging.
