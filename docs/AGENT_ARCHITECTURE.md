# Multi-Agent AI & Integration Architecture — FacultyOS AI v2.0

## 1. Central AI Orchestrator (`orchestratorService.ts`)
- **Role:** Deterministic workflow coordinator managing `AgentExecution` records (`executionId`, `QUEUED`, `PROCESSING`, `AWAITING_APPROVAL`, `COMPLETED`, `FAILED`, `CANCELLED`).
- **Pipeline:**
  1. Ingest trigger (`EMAIL_RECEIVED`, `DOCUMENT_UPLOADED`, `CIRCULAR_PUBLISHED`, `MANUAL_REPROCESS`).
  2. Deduplicate via `idempotencyKey` (`sourceType:sourceId:teacherId`).
  3. Dispatch Agent 01 (Document) or Agent 02 (Email) — if Email has attachments, chain Agent 01 on attachments.
  4. Validate JSON output via Zod; persist `ExtractedEntity`.
  5. Invoke Agent 03 (Task & Priority) to compute weighted priority score & check duplicates.
  6. Create `ApprovalRequest` (human-in-the-loop gate) with proposed task, proposed calendar event, and proposed reminder schedule; notify teacher via Socket.IO + In-App notification.
  7. On Teacher `APPROVE` / `EDIT`: persist `Task` + `TaskAssignment`, invoke Agent 04 (Calendar Sync) and Agent 05 (Schedule Reminders).

---

## 2. Agent Specifications (10-Point Design per Agent)

### Agent 01 — Document Intelligence Agent (`documentAgent.ts`)
1. **Objective:** Extract structured metadata, summaries, and multiple actionable tasks from academic documents (PDF, DOCX, DOC, TXT, PNG, JPG, JPEG).
2. **Input Data:** `documentId`, `filePath`, `mimeType`, `fileHash`, `teacherId`, `departmentId`.
3. **Processing Logic:** SHA-256 deduplication -> Digital text extraction (`pdf-parse`, `mammoth`, `xlsx`, `utf8`) -> If scanned PDF or image (`.png`, `.jpg`, `.jpeg`, or empty PDF text), send file buffer/pages directly to **Gemini 2.5 Flash Multimodal** for OCR + structured extraction.
4. **AI Model:** `gemini-2.5-flash` with `responseMimeType: "application/json"` and strict JSON schema.
5. **Output Structure:** `{ documentCategory, title, department, responsiblePerson, summary, venue, targetAudience, importantInstructions, tasks: [{ title, description, taskCategory, deadline, eventDate, startTime, endTime, urgencyScore, importanceScore }], confidence }`.
6. **Database:** Reads/updates `documents`, writes `extracted_entities`, `agent_executions`, `agent_audit_logs`.
7. **API Endpoints:** `POST /api/teacher/documents/upload`, `POST /api/teacher/documents/:id/reprocess`, `GET /api/teacher/documents`.
8. **Error Handling:** OCR/Gemini failure marks `processingStatus = 'FAILED'`, logs `errorDetails`, allows manual reprocess; low confidence routes to `ApprovalRequest`.
9. **Security:** 15 MB file limit, extension + magic-byte check, `<UNTRUSTED_CONTENT>` prompt isolation, teacher/department ownership checks.
10. **Testing:** Digital PDF, scanned image OCR, multi-task circular PDF, duplicate SHA-256 upload, invalid file rejection.

### Agent 02 — Email Intelligence Agent (`emailAgent.ts`)
> **Verified `@sece.ac.in` Provider Investigation:**  
> Live DNS MX lookup for `sece.ac.in` returned `aspmx.l.google.com` (pref 1) and `alt1..alt4.aspmx.l.google.com` (pref 5, 10). **`@sece.ac.in` uses Google Workspace (Gmail API).** Therefore, Gmail API + Google OAuth 2.0 is the primary institutional connector (Microsoft Graph remains optional/secondary).

1. **Objective:** Monitor connected `@sece.ac.in` Gmail mailboxes, filter verified institutional emails, classify them, extract actions/deadlines, and forward relevant attachments to Agent 01.
2. **Input Data:** `emailAccountId`, `teacherId`, `departmentId`, `lastHistoryId`.
3. **Processing Logic:** OAuth token refresh -> Gmail `users.history.list` (incremental sync) or `users.messages.list` (`q: "from:sece.ac.in"`) -> Verify `From` header domain (exact `@sece.ac.in` or subdomain) & `Authentication-Results` (`spf=pass` / `dkim=pass`) -> Strip/flag forwarded external content -> Classify & extract via Gemini -> Download PDF/DOCX/image attachments and enqueue Agent 01.
4. **AI Model:** `gemini-2.5-flash` structured JSON extraction.
5. **Output Structure:** `{ category, isInstitutionalAcademic, summary, actionRequired, taskTitle, deadline, eventDate, startTime, endTime, venue, urgencyScore, importanceScore, confidence }`.
6. **Database:** Reads/updates `email_accounts`, writes `emails` (unique `(teacherId, providerMessageId)`), `extracted_entities`.
7. **API Endpoints:** `GET /api/oauth/google/url`, `GET /api/oauth/google/callback`, `POST /api/teacher/email/accounts/:id/sync`, `GET /api/teacher/email/messages`, `POST /api/teacher/email/accounts/:id/disconnect`.
8. **Error Handling:** `401 invalid_grant` sets `connectionStatus = 'EXPIRED'` and notifies teacher; rate limits (429) trigger BullMQ backoff.
9. **Security:** Read-only Gmail scope (`gmail.readonly`), AES-256-GCM encrypted OAuth tokens, strict `teacherId` isolation, never processes personal/non-institutional emails.
10. **Testing:** Verified `@sece.ac.in` academic email, external spoofed display name rejection, duplicate `providerMessageId` idempotency, attachment forwarding.

### Agent 03 — Task & Priority Intelligence Agent (`taskPriorityAgent.ts`)
1. **Objective:** Convert approved/extracted responsibilities into structured tasks, compute weighted priority scores, detect duplicates, and flag overdue items.
2. **Input Data:** `ExtractedEntity`, `teacherId`, `departmentId`, existing `CalendarEntry` items for conflict scoring.
3. **Processing Logic:**
   - Compute `DeadlineProximity` (0–100 based on days until deadline) and `CalendarConflict` (0–100 based on overlapping `CalendarEntry`/`Timetable` slots).
   - Compute `priorityScore = 0.40 * Urgency + 0.30 * Importance + 0.20 * DeadlineProximity + 0.10 * CalendarConflict`.
   - Map score to `CRITICAL` (80–100), `HIGH` (60–79), `MEDIUM` (40–59), `LOW` (0–39) using configurable `SystemConfig` weights/thresholds.
   - Deduplicate against active tasks via `(sourceType, sourceId)` and normalized title + deadline day.
4. **AI Model:** Deterministic scoring engine (uses Agent 01/02 `urgencyScore` and `importanceScore`).
5. **Output Structure:** `{ priorityScore, priority, isDuplicate, existingTaskId, recommendedAction }`.
6. **Database:** `tasks`, `task_assignments`, `system_configs`.
7. **API Endpoints:** `GET /api/teacher/tasks`, `GET /api/teacher/tasks/recommended`, `PATCH /api/teacher/tasks/:assignmentId`, `PATCH /api/super-admin/ai-config`.
8. **Error Handling:** Invalid/missing deadline defaults `DeadlineProximity = 20` and flags manual review if required.
9. **Security:** Backend-enforced `teacherId` / `departmentId` filters on all task queries.
10. **Testing:** Priority score boundary tests (39, 40, 60, 80), duplicate suppression, overdue cron transition.

### Agent 04 — Calendar & Scheduling Agent (`calendarAgent.ts`)
1. **Objective:** Synchronize approved events and deadlines with Google Calendar (and Timetable), detect conflicts, and suggest free slots.
2. **Input Data:** Approved `Task` / `CalendarEntry`, `teacherId`, Google OAuth tokens.
3. **Processing Logic:** Check overlaps against `Timetable` + `CalendarEntry` + Google Calendar `freebusy.query` -> If conflict, compute 2–3 alternative free slots -> Create/update/cancel Google Calendar event (`events.insert/patch/delete`) -> Store `externalEventId` & `syncStatus = 'SYNCED'`. Date-only deadlines create all-day events (`start.date` / `end.date`), never invented times.
4. **AI Model:** Deterministic scheduling + optional Gemini natural-language conflict summary.
5. **Output Structure:** `{ calendarEntryId, externalEventId, syncStatus, hasConflict, conflictReason, suggestedSlots }`.
6. **Database:** `calendar_entries` (add `externalProvider`, `externalEventId`, `isAllDay`).
7. **API Endpoints:** `GET /api/teacher/my-calendar`, `POST /api/teacher/calendar/sync`, `GET /api/teacher/calendar/conflicts`.
8. **Error Handling:** API failure keeps `syncStatus = 'PENDING'` for BullMQ retry without losing local `CalendarEntry`.
9. **Security:** `calendar.events` OAuth scope, idempotent `externalEventId` checks to prevent duplicate calendar events.
10. **Testing:** All-day deadline event, timed meeting conflict detection, event update & cancellation sync.

### Agent 05 — Communication & Reminder Agent (`communicationAgent.ts`)
1. **Objective:** Deliver 5-day, 3-day, 1-day, deadline-day, and overdue reminders via WhatsApp Business Cloud API, Email, and In-App notifications.
2. **Input Data:** `NotificationJob` (`5_DAY`, `3_DAY`, `1_DAY`, `DEADLINE_DAY`, `OVERDUE`), `User` preferences, `TaskAssignment`.
3. **Processing Logic:** BullMQ scheduled/repeatable job triggers -> Verify `assignmentStatus` is not `COMPLETED`/`CANCELLED` -> Check `teacher.whatsappConsent` & `notificationPreferences` -> Dispatch WhatsApp approved template (`type: 'template'`) via Meta Graph API v21.0 + Email reminder via institutional SMTP/Gmail -> Record `NotificationLog` & `Notification` -> Auto-cancel all future jobs on task completion.
4. **AI Model:** None required (template-driven for reliability and WhatsApp compliance).
5. **Output Structure:** `{ jobId, channel, status, providerMessageId, sentAt }`.
6. **Database:** `notification_jobs`, `notification_logs`, `notifications`.
7. **API Endpoints:** `POST /api/webhooks/whatsapp` (Meta delivery status webhook), `GET /api/webhooks/whatsapp` (verification), `GET /api/teacher/notifications`, `PATCH /api/teacher/preferences`.
8. **Error Handling:** BullMQ exponential retry (max 3 attempts), permanent errors logged to `notification_logs`.
9. **Security:** Meta `X-Hub-Signature-256` webhook verification, strict opt-in (`whatsappConsent`) enforcement.
10. **Testing:** 5/3/1/0/overdue schedule generation, auto-cancel on completion, Meta webhook status update.
