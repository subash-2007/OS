# API Specification — FacultyOS AI v2.0

Base URL: `/api` (Auth via `Authorization: Bearer <accessToken>` + HttpOnly refresh cookie).

---

## 1. Existing Endpoints (Preserved)
- **Auth (`/api/auth`):** `POST /login`, `POST /refresh`, `POST /logout`, `GET /me`, `PATCH /profile`, `PATCH /change-password`
- **Super Admin (`/api/super-admin`):** `GET /dashboard`, `GET /departments`, `POST /departments`, `GET /users`, `POST /users`, `PATCH /users/:id/toggle-status`, `GET /audit-logs`, `GET /ai-config`, `PATCH /ai-config`, `GET /ai-logs`
- **Department Admin (`/api/department-admin`):** `GET /dashboard`, `GET/POST/PATCH /teachers`, `GET/POST /tasks`, Academic CRUD (`/academic-years`, `/semesters`, `/classes`, `/subjects`, `/teacher-assignments`, `/academic-events`, `/academic-calendar/*`, `/timetables`), `GET/POST /circulars`, `GET /notification-jobs`
- **Teacher (`/api/teacher`):** `GET /dashboard`, `GET /academic-calendar`, `GET /timetable`, `GET /my-calendar`, `GET /tasks`, `PATCH /tasks/:assignmentId`, `GET /email/accounts`, `POST /email/connect`, `POST /email/accounts/:id/sync`, `POST /email/accounts/:id/disconnect`, `GET /email/messages`, `GET /circulars`, `PATCH /circulars/:id/status`, `GET /documents`, `POST /documents/upload`, `GET /documents/:id/download`
- **Notifications (`/api/notifications`):** `GET /`, `PATCH /:id/read`, `PATCH /read-all`

---

## 2. New Endpoints Required for PRD v2.0

### OAuth 2.0 Connectors (`/api/oauth`)
| Method | Endpoint | Role | Description |
|---|---|---|---|
| `GET` | `/api/oauth/google/url` | `TEACHER` | Generate Google OAuth 2.0 consent URL (`gmail.readonly` + `calendar.events` scopes, signed `state`) |
| `GET` | `/api/oauth/google/callback` | Public (state-verified) | Exchange auth code for tokens, verify `@sece.ac.in` email, encrypt & store in `connected_accounts` / `email_accounts` |
| `POST` | `/api/oauth/google/disconnect` | `TEACHER` | Revoke Google token and mark account `DISCONNECTED` |

### Human Approval Workflow (`/api/teacher/approvals`)
| Method | Endpoint | Role | Description |
|---|---|---|---|
| `GET` | `/api/teacher/approvals` | `TEACHER` | List pending/reviewed `ApprovalRequest` items with source ref, confidence, proposed task/calendar/reminders |
| `POST` | `/api/teacher/approvals/:id/approve` | `TEACHER` | Approve AI extraction as-is; triggers Agent 04 (Calendar) & Agent 05 (Reminders) |
| `PATCH` | `/api/teacher/approvals/:id/edit` | `TEACHER` | Edit title/deadline/priority/event times and approve |
| `POST` | `/api/teacher/approvals/:id/reject` | `TEACHER` | Reject extraction with optional reason; cancels workflow |

### AI Chat Assistant (`/api/teacher/assistant`)
| Method | Endpoint | Role | Description |
|---|---|---|---|
| `GET` | `/api/teacher/assistant/sessions` | `TEACHER` | List teacher's chat sessions |
| `POST` | `/api/teacher/assistant/chat` | `TEACHER` | Send natural-language query; returns Gemini response grounded in teacher's authorized tasks, emails, docs, and calendar |
| `DELETE` | `/api/teacher/assistant/sessions/:id` | `TEACHER` | Delete a chat session |

### Calendar Sync & Conflicts (`/api/teacher/calendar`)
| Method | Endpoint | Role | Description |
|---|---|---|---|
| `POST` | `/api/teacher/calendar/sync` | `TEACHER` | Trigger bidirectional sync with Google Calendar |
| `GET` | `/api/teacher/calendar/conflicts` | `TEACHER` | Return detected schedule overlaps + suggested alternative free slots |

### Orchestrator & Monitoring (`/api/super-admin/agents`, `/api/department-admin/agents`)
| Method | Endpoint | Role | Description |
|---|---|---|---|
| `GET` | `/api/super-admin/agents/executions` | `SUPER_ADMIN` | List `AgentExecution` records with filter by status/agent/department |
| `POST` | `/api/super-admin/agents/executions/:id/retry` | `SUPER_ADMIN` | Retry a failed agent execution |
| `GET` | `/api/super-admin/analytics` | `SUPER_ADMIN` | Platform-wide workload, agent accuracy, and reminder delivery metrics |
| `GET` | `/api/department-admin/analytics` | `DEPARTMENT_ADMIN` | Department-scoped faculty workload & completion analytics |
| `GET` | `/api/department-admin/agents/activity` | `DEPARTMENT_ADMIN` | Department-scoped agent execution history |

### Webhooks (`/api/webhooks`)
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/webhooks/whatsapp` | Meta Verify Token | Webhook verification handshake |
| `POST` | `/api/webhooks/whatsapp` | `X-Hub-Signature-256` | Update `NotificationJob` & `NotificationLog` delivery status (`SENT`, `DELIVERED`, `READ`, `FAILED`) |
