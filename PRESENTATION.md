# FacultyOS AI — Presentation Deck
### One Intelligence. Every Academic Workflow.

---

## Slide 1: Executive Overview

**FacultyOS AI** is an enterprise MERN + TypeScript + Multi-Agent AI platform built for college faculty and department administrators.

- **Target Institution:** Sri Eshwar College of Engineering (`@sece.ac.in`)
- **Core Philosophy:**
  *Receive Once -> Understand Automatically -> Extract Everything -> Organize Intelligently -> Approve When Necessary -> Execute -> Track -> Remind.*
- **Roles Supported:** Super Admin, Department Admin, Teaching Staff

---

## Slide 2: Problem Statement & Solution

| Traditional Challenge | FacultyOS AI Solution |
|---|---|
| Important institutional emails missed | Automated `@sece.ac.in` Email Intelligence Agent |
| Manual reading of circulars & PDFs | AI Document Understanding with Multimodal OCR |
| Manual timetable & calendar entry | Personal Timetable OCR + Unified Calendar Sync |
| Unstructured task prioritization | Deterministic Weighted Priority Scoring (`0–100`) |
| Missed deadlines & meetings | Proactive WhatsApp, Email & In-App Reminders |
| Fragmented academic tools | Centralized Role-Based Academic Workspace |

---

## Slide 3: Technology Stack & Cloud Infrastructure

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS v4, TanStack Query, Socket.IO Client (hosted on **Vercel**)
- **Backend API:** Node.js, Express, TypeScript, Mongoose, Zod, JWT + Refresh Rotation (hosted on **Render**)
- **Background Workers:** BullMQ + Redis (`ioredis` + `@upstash/redis` on **Upstash**, Render Background Worker)
- **Database:** MongoDB Atlas (`teacher_workflow_db`)
- **AI Engine:** Google Gemini (`@google/genai`, `gemini-3.5-flash-lite` with `gemini-3.5-flash` fallback, `responseSchema`, exponential backoff + jitter)
- **External Integrations:** Google Workspace OAuth 2.0 (Gmail API + Google Calendar API), WhatsApp Business Cloud API, Nodemailer SMTP

---

## Slide 4: Multi-Agent Architecture & Central Orchestrator

```mermaid
flowchart TD
    S["Sources: Gmail (@sece.ac.in) / PDFs / Images / Circulars / Timetable"] --> O["Central AI Orchestrator"]
    O --> A1["Agent 01: Document Intelligence"]
    O --> A2["Agent 02: Email Intelligence"]
    A1 --> A3["Agent 03: Task & Priority Intelligence"]
    A2 --> A3
    A3 --> G["Human Approval Gate (Approve / Edit / Reject / Delete)"]
    G --> A4["Agent 04: Calendar & Scheduling"]
    G --> A5["Agent 05: Communication & Reminder"]
```

- **Traceability:** Every run creates an `AgentExecution` (`executionId`) with `idempotencyKey` deduplication and `AgentAuditLog` records.
- **Human-in-the-Loop:** AI never mutates external calendars or sends reminders without teacher approval.

---

## Slide 5: Agent 01 — Document Intelligence Agent

- **Supported Formats:** PDF (digital & scanned), DOCX, DOC, XLSX, XLS, TXT, PNG, JPG, JPEG.
- **Capabilities:**
  - SHA-256 file deduplication.
  - Gemini Multimodal OCR for scanned PDFs and images.
  - Multi-task extraction from a single circular or notice.
- **AI Document Understanding (9 Structured Sections):**
  1. Document Overview & Classification (`Academic` / `Administrative` / `Personal`, Urgency, Action/Deadline/Meeting flags)
  2. What This Document Is About (Purpose & Why Issued)
  3. Plain-English Detailed Explanation
  4. Extracted Facts (Dates, Times, Venues, People, Contacts)
  5. Key Instructions & Highlights
  6. Teacher Responsibilities
  7. Action Items (Create Task / Add to Calendar / Edit / Ignore)
  8. AI Recommendations & Unclear Details
  9. Original Extracted Text Verification

---

## Slide 6: Agent 02 — Email Intelligence Agent (`@sece.ac.in`)

- **Verified Institutional Domain:** Google Workspace (`aspmx.l.google.com` MX verified for `sece.ac.in`).
- **OAuth & Security:**
  - One-time Google OAuth 2.0 (`gmail.readonly`) with AES-256-GCM encrypted tokens (`v2:` `ENCRYPTION_KEY`).
  - Sender domain & `Authentication-Results` (`spf=pass` / `dkim=pass`) verification.
- **Resilient Background Sync:**
  - BullMQ repeatable polling + incremental Gmail `historyId` tracking.
  - Automatic `404` (`Requested entity was not found`) recovery: controlled resync on expired `historyId`, safe skip on deleted individual messages.
  - Classifies meetings, submissions, circulars, exams, and announcements.

---

## Slide 7: Agent 03 — Task & Priority Intelligence Agent

- **Deterministic Priority Scoring Formula:**
  $$P = 0.40 \times \text{Urgency} + 0.30 \times \text{Importance} + 0.20 \times \text{Deadline Proximity} + 0.10 \times \text{Calendar Conflict}$$
- **Priority Tiers:**
  - **CRITICAL:** 80–100
  - **HIGH:** 60–79
  - **MEDIUM:** 40–59
  - **LOW:** 0–39
- **Capabilities:** Duplicate task suppression, automated overdue detection, next-best-task recommendation, and full **Approval Lifecycle** (Approve, Edit, Reject, Soft-Delete).

---

## Slide 8: Agent 04 — Calendar & Scheduling Agent

- **Unified Academic & Personal Calendar:**
  - Combines Confirmed Personal Timetable, Department Timetable, Academic Calendar (`2026–2027 Even Semester`), Meetings, Task Deadlines, and Personal Events.
- **Views & Controls:**
  - Day, Week, Month, Agenda views + category toggles (Timetable, Task Deadlines, Meetings, Academic Events).
- **External Sync & Conflict Detection:**
  - Bidirectional Google Calendar API sync (`events.insert/patch/delete`) with idempotent `externalEventId`.
  - Non-destructive overlap detection with alternative free-slot suggestions.

---

## Slide 9: Agent 05 — Communication & Reminder Agent

- **Channels:** WhatsApp Business Cloud API, Institutional Email (Nodemailer), and Real-Time In-App Notifications (Socket.IO).
- **Automated Schedules (Asia/Kolkata):**
  - **Daily Morning Timetable Summary** (default `07:00 AM IST`, respects holidays and working-day preferences).
  - **5-Offset Deadline Reminders:** 5 days, 3 days, 1 day, Deadline Day, and Overdue.
- **Reliability:**
  - BullMQ persistent jobs survive server restarts.
  - Automatically cancels pending reminders when a teacher marks a task completed.
  - Delivery tracking via `NotificationLog` and Meta webhook (`X-Hub-Signature-256`).

---

## Slide 10: Core Application Modules

1. **My Personal Timetable:** Upload PDF/image -> Gemini OCR -> Editable review grid -> Confirm -> Daily/Current/Next class view + WhatsApp summary.
2. **Task Schedule:** AI approval proposals + manual **Add Task** + independent per-teacher completion tracking.
3. **Overall Academic Calendar:** Official 2026–2027 Even Semester calendar (73 events across Dec 2026 – Jul 2027) with Department Admin verification & teacher sync.
4. **Daily Circular Reception:** Versioned circulars with interactive action checklists and completion percentages.
5. **AI Academic Assistant:** Natural-language chat grounded strictly in the teacher's authorized tasks, timetable, calendar, emails, circulars, and documents.

---

## Slide 11: Security, RBAC & Data Isolation

- **Three-Tier RBAC:** `SUPER_ADMIN`, `DEPARTMENT_ADMIN`, `TEACHER` enforced on every backend route.
- **Tenant & Privacy Isolation:** Backend queries enforce `departmentId` and `teacherId`; teachers never access other teachers' emails, documents, or tasks.
- **Authentication:** JWT access tokens + rotating refresh tokens, plus `@sece.ac.in` Google ID-token verification (`verifyIdToken`) with `SUPER_ADMIN` blocked from passwordless SSO.
- **Prompt Injection Defense:** Untrusted document/email payloads isolated inside `<UNTRUSTED_CONTENT>` tags and validated with strict Zod schemas + `responseSchema`.

---

## Slide 12: Deployment & Verification Summary

- **Production Topology:**
  - Frontend on **Vercel** (`frontend/vercel.json`, `VITE_API_URL`)
  - API & Worker on **Render** (`render.yaml`: `facultyos-api` + `facultyos-worker`)
  - MongoDB Atlas (`teacher_workflow_db`) + Upstash Redis (`rediss://` TLS)
- **Verified Checks:**
  - Backend `typecheck` & `build`: Passed
  - `test:phase1` (Env, Gemini, Encryption, Models, MongoDB Atlas, Upstash BullMQ): 6/6 Passed
  - `test:features` (Agents, 503/Schema Retries, Google Sign-In, Personal Timetable): 8/8 Passed
  - `verifyAll` (Auth, RBAC, Tasks, Timetable 409, AI Config): 5/5 Passed
  - Frontend `vite build`: Passed (1758 modules)
