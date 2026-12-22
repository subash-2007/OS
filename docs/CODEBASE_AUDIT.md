# Codebase Audit Report — FacultyOS

**Audited Repository:** `d:\Downloads\FacultyOS-main\FacultyOS-main`  
**Audit Date:** 2026-12-22  
**Stack Verified:** MERN + TypeScript (`Express 4.21`, `Mongoose 8.9`, `React 18.3`, `Vite 6`, `Tailwind CSS v4`, `Socket.IO 4.8`, `Zod 3.24`)

---

## 1. Executive Audit Summary

The existing codebase is a well-structured **Phase 1 + partial Phase 2–7 foundation** of FacultyOS. Core RBAC, authentication, department/teacher management, manual task assignment, academic calendar/timetable management, and basic document upload/circular ingestion are genuinely implemented and backed by integration tests (`backend/src/scripts/verifyAll.ts`).

However, **all five PRD v2.0 AI agents, OAuth email/calendar connectors, Google Gemini integration, OCR, BullMQ+Redis background workers, human approval workflows, AI chat assistant, and production WhatsApp template/webhook delivery are either stubbed, using OpenAI instead of Gemini, or not implemented.**

---

## 2. Backend Architecture Audit

### 2.1 Entry Point, Middleware & Security
- `backend/src/app.ts` & `backend/src/server.ts`:
  - **Implemented:** `helmet()`, `cors({ origin: env.frontendUrl, credentials: true })`, `express.json({ limit: '5mb' })`, `cookie-parser`, `express-rate-limit` (300 req / 15 min on `/api`), `/api/health`, centralized `errorHandler`.
  - **Implemented:** Socket.IO server with JWT handshake verification (`verifyAccessToken`) joining `user:${userId}` and `dept:${departmentId}` rooms.
  - **Issue:** `startReminderWorker()` uses an in-memory `setInterval(..., 60_000)` inside `server.ts` rather than BullMQ + Redis. On Render/serverless restarts or multi-instance scaling, jobs can be duplicated or delayed.
- `backend/src/middleware/auth.ts`:
  - **Implemented:** `authenticate`, `authorize(...roles)`, `enforceDepartmentScope`. Queries `User` on every request to verify `status === 'ACTIVE'`.
- `backend/src/utils/encryption.ts`:
  - **Implemented:** AES-256-GCM encryption/decryption (`encryptSecret`, `decryptSecret`), **but** derives the encryption key via `sha256(env.jwtAccessSecret)` instead of a dedicated `ENCRYPTION_KEY` environment variable (rotating JWT secrets would break all stored OAuth tokens).

### 2.2 MongoDB Schemas (`backend/src/models/`)
Verified 21 Mongoose models targeting `teacher_workflow_db`:
- **Core:** `Department`, `User`, `Task`, `TaskAssignment`, `Notification`, `AuditLog`, `SystemConfig`.
- **Academic:** `AcademicYear`, `Semester`, `ClassSection`, `Subject`, `TeacherAssignment`, `AcademicEvent`, `Timetable`.
- **AI / Integrations (Partial):** `AcademicDocument`, `Email`, `EmailAccount`, `CalendarEntry`, `Circular`, `NotificationJob`, `AIProcessingLog`.
- **Missing vs PRD v2.0:** `extracted_entities`, `agent_executions`, `approval_requests`, `agent_audit_logs`, `notification_logs`, `chat_sessions`, `reminder_schedules` (currently `NotificationJob` covers part of this). Also `TaskPriority` only supports `HIGH | MEDIUM | LOW` (missing `CRITICAL` and numeric `priorityScore`).

### 2.3 Services Audit (`backend/src/services/`)
- `aiWorkflowService.ts`:
  - **Critical Finding:** Hardcoded to `https://api.openai.com/v1/chat/completions` (`gpt-4o-mini`) despite PRD specifying **Google Gemini API**.
  - **Architecture:** Single monolithic LLM call (`runCentralAIWorkflow`) instead of a Central Orchestrator + 5 specialized agents.
  - **Confidence Gating:** Reads `SystemConfig` (`highConfidenceThreshold: 0.85`, `mediumConfidenceThreshold: 0.65`) and marks tasks `AWAITING_CLARIFICATION` when medium-confidence, **but** there is no `ApprovalRequest` model or Approve/Edit/Reject workflow.
- `documentService.ts`:
  - **Implemented:** SHA-256 deduplication (`fileHash`), `pdf-parse` for digital PDFs, `mammoth` for DOCX/DOC, `xlsx` for spreadsheets, `utf8` for TXT.
  - **Stubbed:** Scanned PDFs and images (`.jpg`, `.jpeg`, `.png`) return placeholder strings (`[Image document ... uploaded — OCR text extraction queued]`). **No OCR engine (PaddleOCR/Tesseract/Gemini Vision) exists.**
  - **Limitation:** Synchronous execution inside the HTTP upload request; extracts at most 1 task per document instead of multiple tasks.
- `emailService.ts`:
  - **Stubbed:** `connectEmailAccount()` stores `encryptSecret('oauth_pending')` without performing any OAuth 2.0 authorization code flow.
  - **Stubbed:** `syncEmailAccount()` updates `lastSyncAt = new Date()` and returns `{ newProcessedCount: 0 }` with comment `// Real OAuth incremental sync runs here...`.
  - **Missing:** No `@sece.ac.in` domain verification, no Gmail API or Microsoft Graph API calls, no attachment forwarding to Document Agent.
- `calendarService.ts`:
  - **Implemented:** `getUnifiedTeacherCalendar()` merges `CalendarEntry` records and projected `Timetable` slots with non-destructive overlap detection (`timesOverlap`).
  - **Missing:** Zero external calendar integration (no Google Calendar API, no Microsoft Graph Calendar API, no OAuth tokens for calendars, no event push/update/cancel sync).
- `reminderService.ts` & `whatsappService.ts`:
  - **Implemented:** Schedules `5_DAY`, `3_DAY`, `1_DAY` `NotificationJob` records; cancels pending jobs on task completion; reschedules on deadline change; sends plain `type: 'text'` messages to `https://graph.facebook.com/v21.0/${phoneNumberId}/messages`.
  - **Missing:** `DEADLINE_DAY` and `OVERDUE` jobs are in the enum (`NotificationJob.ts`) but **never scheduled** in `REMINDER_OFFSETS`. No email reminder channel (`Notification` only records `WHATSAPP`). Uses free-form text instead of WhatsApp approved templates (`type: 'template'`). No delivery-status webhook handler. No BullMQ + Redis worker.
- `taskService.ts`:
  - **Implemented:** Multi-teacher `TaskAssignment` creation, duplicate detection by `(sourceType, sourceId)` and normalized title + deadline day, automatic `CalendarEntry` + reminder scheduling.
  - **Missing:** Weighted priority scoring algorithm (`0.40*Urgency + 0.30*Importance + 0.20*DeadlineProximity + 0.10*CalendarConflict`), `CRITICAL` priority tier, overdue detection job.

---

## 3. Frontend Architecture Audit (`frontend/src/`)

- **Implemented & Functional:**
  - `AuthContext.tsx` & `api/client.ts`: JWT + refresh token rotation interceptor, role-based `ProtectedRoute`.
  - `AppShell.tsx`: Responsive collapsible sidebar, role-based navigation, IST date header, notifications dropdown, profile modal.
  - **Super Admin (5 pages):** `SuperAdminDashboard`, `DepartmentsPage`, `UsersManagementPage`, `AIIntegrationsPage` (configures thresholds & shows env status), `AuditLogsPage`.
  - **Department Admin (7 pages):** `DepartmentAdminDashboard`, `TeachersManagementPage`, `DepartmentTasksPage`, `AcademicManagementPage`, `AdminAcademicCalendarPage`, `AdminTimetablePage`, `AdminCircularsPage`.
  - **Teacher (8 pages):** `TeacherDashboard`, `TeacherAcademicCalendarPage`, `TeacherTimetablePage`, `TeacherTasksPage`, `MyCalendarPage`, `EmailIntegrationPage` (UI ready, backend sync stubbed), `CircularReceptionPage`, `DocumentIntelligencePage` (UI ready, OCR/multi-task missing).
- **Missing vs PRD v2.0:**
  - **Teacher Portal:** No **AI Assistant (Chat)** page, no **Approval Requests** review/edit/reject UI, no **Notification Center** dedicated page (only topbar dropdown), no Google/Outlook Calendar OAuth connect UI.
  - **Department Admin Portal:** No Department Analytics page, no AI Agent Activity monitoring page, no Department Notifications config page.
  - **Super Admin Portal:** No AI Agent Management (5-agent execution monitor/retry) page, no Platform Analytics page, no System Settings page.

---

## 4. Environment & Deployment Audit
- `backend/.env.example`: Lists `MONGODB_URI`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `REDIS_URL`, `AI_PROVIDER`, `AI_API_KEY`, `WHATSAPP_API_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `GMAIL_CLIENT_ID/SECRET`, `MICROSOFT_CLIENT_ID/SECRET`. Missing `GOOGLE_REDIRECT_URI`, `WHATSAPP_WEBHOOK_VERIFY_TOKEN`, `ENCRYPTION_KEY`, `EMAIL_SMTP_*` or Gmail send config.
- **Deployment:** No `vercel.json` or `render.yaml` present in the repo yet. `node_modules` are not installed locally in the workspace.
