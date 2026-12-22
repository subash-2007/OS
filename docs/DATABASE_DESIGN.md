# Database Design — FacultyOS AI v2.0

**Database:** `teacher_workflow_db` (MongoDB via Mongoose)  
**Isolation Rule:** All tenant/user-owned collections include `departmentId` and/or `teacherId`, indexed and enforced in backend queries.

---

## 1. Existing Collections (21 Collections — Preserved)
- **Core:** `departments`, `users`, `tasks`, `task_assignments`, `notifications`, `audit_logs`, `system_configs`
- **Academic:** `academic_years`, `semesters`, `class_sections`, `subjects`, `teacher_assignments`, `academic_events`, `timetables`
- **AI / Integrations:** `documents`, `emails`, `email_accounts`, `calendar_entries`, `circulars`, `notification_jobs`, `ai_processing_logs`

---

## 2. Schema Extensions to Existing Collections

### `tasks`
- Add `priorityScore: Number` (0–100, indexed).
- Extend `priority` enum: `['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']`.
- Extend `overallStatus` enum: add `'AWAITING_APPROVAL'`.
- Add `approvalRequestId: ObjectId` (ref `ApprovalRequest`).

### `calendar_entries`
- Add `externalProvider: { type: String, enum: ['GOOGLE', 'OUTLOOK', null], default: null }`.
- Add `externalEventId: { type: String, default: null, index: true }`.
- Add `isAllDay: { type: Boolean, default: false }`.

### `email_accounts` (or unified `connected_accounts`)
- Add `scopes: [String]`.
- Add `lastHistoryId: String` (for Gmail incremental `history.list` sync).
- Add `calendarSyncEnabled: Boolean`.

### `system_configs`
- Add `priorityWeights: { urgency: 0.40, importance: 0.30, deadlineProximity: 0.20, calendarConflict: 0.10 }`.
- Add `priorityThresholds: { critical: 80, high: 60, medium: 40 }`.
- Add `reminderOffsetsDays: [5, 3, 1, 0]` + `overdueEnabled: true`.

---

## 3. New Collections (PRD v2.0)

### `agent_executions`
- `_id`, `executionId` (UUID, unique), `triggerType` (`EMAIL | DOCUMENT | CIRCULAR | MANUAL`), `sourceId`, `teacherId`, `departmentId`
- `status`: `'QUEUED' | 'PROCESSING' | 'AWAITING_APPROVAL' | 'COMPLETED' | 'FAILED' | 'CANCELLED'`
- `steps`: `[{ agentName, status, startedAt, completedAt, durationMs, error }]`
- `idempotencyKey` (unique index), `createdAt`, `updatedAt`

### `extracted_entities`
- `_id`, `executionId`, `sourceType`, `sourceId`, `teacherId`, `departmentId`
- `documentCategory`, `title`, `summary`, `responsiblePerson`, `venue`, `targetAudience`, `importantInstructions`
- `extractedTasks`: `[{ title, description, taskCategory, deadline, eventDate, startTime, endTime, urgencyScore, importanceScore }]`
- `confidence`: `Number` (0–1), `rawModelOutput`: `Mixed`

### `approval_requests`
- `_id`, `executionId`, `extractedEntityId`, `teacherId`, `departmentId`, `sourceType`, `sourceId`
- `status`: `'PENDING' | 'APPROVED' | 'EDITED_AND_APPROVED' | 'REJECTED'`
- `proposedTask`: `{ title, description, category, deadline, priority, priorityScore }`
- `proposedCalendarEvent`: `{ title, startDate, endDate, startTime, endTime, venue, isAllDay }`
- `proposedReminders`: `[{ reminderType, scheduledAt }]`
- `confidence`: `Number`, `reviewedAt`: `Date`, `rejectionReason`: `String`
- Index: `{ teacherId: 1, status: 1, createdAt: -1 }`

### `notification_logs`
- `_id`, `jobId` (ref `NotificationJob`), `teacherId`, `departmentId`, `channel` (`WHATSAPP | EMAIL | IN_APP`)
- `providerMessageId`, `status` (`QUEUED | SENT | DELIVERED | READ | FAILED`), `errorMessage`, `timestamp`

### `agent_audit_logs`
- `_id`, `executionId`, `agentName`, `action`, `teacherId`, `departmentId`, `details` (`Mixed`), `timestamp`

### `chat_sessions`
- `_id`, `teacherId`, `departmentId`, `title`, `messages`: `[{ role: 'user' | 'assistant', content, citations: [{ entityType, entityId, title }], timestamp }]`, `createdAt`, `updatedAt`
- Index: `{ teacherId: 1, updatedAt: -1 }`
