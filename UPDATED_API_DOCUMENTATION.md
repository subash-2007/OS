# Updated API Documentation — FacultyOS AI v3.0

Base URL: `/api`

## Authentication & Google SSO
- `POST /api/auth/login` — Email + password login
- `POST /api/auth/refresh` — Refresh token rotation
- `GET /api/oauth/google/login-url` — Public Google `@sece.ac.in` Sign-In URL
- `GET /api/oauth/google/url` — Authenticated Teacher Gmail/Calendar connect URL
- `GET /api/oauth/google/callback` — OAuth callback (verifies Google ID token for SSO login, or stores encrypted tokens for Gmail/Calendar sync)

## Personal Timetable & Notification Preferences
- `GET /api/teacher/personal-timetable` — Confirmed timetable, pending draft, history, and IST daily/current/next/tomorrow schedule
- `POST /api/teacher/personal-timetable/upload` — Upload PDF/PNG/JPG/JPEG for Gemini OCR extraction
- `PATCH /api/teacher/personal-timetable/:id/confirm` — Review/edit entries and confirm timetable
- `DELETE /api/teacher/personal-timetable/:id` — Soft-delete timetable version
- `GET /api/teacher/notification-preferences` — Get WhatsApp/Email/Daily Timetable preferences
- `PATCH /api/teacher/notification-preferences` — Update delivery time, working days, quiet hours

## Tasks & AI Approvals
- `GET /api/teacher/tasks` / `POST /api/teacher/tasks` / `PATCH /api/teacher/tasks/:assignmentId`
- `GET /api/teacher/tasks/recommended`
- `GET /api/teacher/approvals`
- `POST /api/teacher/approvals/:id/approve`
- `PATCH /api/teacher/approvals/:id/edit`
- `POST /api/teacher/approvals/:id/reject`
- `DELETE /api/teacher/approvals/:id` — Auditable soft-delete (prevents retry resurrection)

## Unified Calendar, Circulars, Documents & AI Assistant
- `GET /api/teacher/my-calendar` / `POST /api/teacher/my-calendar/events` / `DELETE /api/teacher/my-calendar/events/:id`
- `POST /api/teacher/calendar/sync` / `GET /api/teacher/calendar/conflicts`
- `PATCH /api/teacher/circulars/:id/actions/:actionIndex` — Toggle circular action completion
- `POST /api/teacher/documents/:id/add-tasks` / `POST /api/teacher/documents/:id/add-events` / `POST /api/teacher/documents/:id/reprocess`
- `GET /api/teacher/assistant/sessions` / `POST /api/teacher/assistant/chat` / `DELETE /api/teacher/assistant/sessions/:id`
