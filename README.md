# FacultyOS AI — Intelligent Academic Workflow OS

An enterprise MERN + TypeScript + Multi-Agent AI platform for college faculty and department administrators to automate academic workflow management, document understanding, email intelligence, timetabling, calendar synchronization, and proactive reminders.

**Core Philosophy:** *Receive Once -> Understand Automatically -> Extract Everything -> Organize Intelligently -> Approve When Necessary -> Execute -> Track -> Remind.*

---

## Tech Stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS v4, React Router, TanStack Query, Axios, Lucide React, Socket.IO Client
- **Backend:** Node.js, Express, TypeScript, Mongoose (MongoDB Atlas), JWT + Refresh Token Rotation, Zod, Helmet, Rate Limiting, Socket.IO
- **AI & Orchestration:** Google Gemini (`@google/genai`, `gemini-3.5-flash-lite` with `gemini-3.5-flash` fallback, `responseSchema`, exponential backoff + jitter, schema correction retries)
- **Background Jobs & Queues:** BullMQ + Redis (`ioredis` + `@upstash/redis`)
- **Integrations:** Google Workspace OAuth 2.0 (Gmail API `@sece.ac.in` + Google Calendar API), WhatsApp Business Cloud API, Nodemailer SMTP
- **Deployment:** Vercel (Frontend) + Render (Web Service & Background Worker)

---

## Key Implemented Capabilities (v3.0)

1. **Role-Based Portals & Security:**
   - `SUPER_ADMIN`, `DEPARTMENT_ADMIN`, and `TEACHER` portals with strict backend RBAC, department/teacher data isolation, AES-256-GCM credential encryption (`v2:` `ENCRYPTION_KEY`), and `@sece.ac.in` Google ID-token Sign-In.
2. **My Personal Timetable Intelligence:**
   - Upload PDF/PNG/JPG/JPEG timetables for Gemini multimodal OCR extraction, interactive review/edit/confirm grid, IST daily/current/next/tomorrow class views, and configurable 7:00 AM IST WhatsApp daily timetable summaries.
3. **Task Schedule & Human Approval Workflow:**
   - Central AI Orchestrator creates `ApprovalRequest` proposals with weighted priority scoring (`0.40 * Urgency + 0.30 * Importance + 0.20 * Deadline Proximity + 0.10 * Calendar Conflict`).
   - Teachers can **Approve**, **Edit**, **Reject**, or **Delete** AI proposals, and create manual tasks via **Add Task**.
4. **Unified My Calendar:**
   - Combines personal timetables, department timetables, task deadlines, meetings, academic events, and Google Calendar sync with category toggles, conflict detection, and personal event creation.
5. **Institutional Email Intelligence (`@sece.ac.in`):**
   - Google Workspace OAuth 2.0, verified `@sece.ac.in` sender & SPF/DKIM filtering, incremental `historyId` sync with automatic `404` cursor recovery, and BullMQ background polling.
6. **Daily Circular Reception:**
   - Versioned circular tracking with actionable checklist items and completion progress.
7. **Document Intelligence (AI Document Understanding):**
   - Detailed structured analysis covering Document Overview, Purpose, Plain-English Explanation, Extracted Facts, Key Instructions, Teacher Responsibilities, Action Items (Create Task / Add to Calendar / Edit / Ignore), AI Recommendations, and Original Extracted Text.
8. **AI Academic Assistant:**
   - RBAC-scoped natural-language assistant grounded in the teacher's tasks, timetable, calendar, emails, circulars, and documents.

---

## Local Setup & Running

### Prerequisites
- Node.js 20+
- MongoDB Atlas (or local MongoDB)
- Upstash Redis (or local Redis)
- Google Gemini API Key (`GEMINI_API_KEY`)

### 1. Backend API & Worker
```bash
cd backend
cp .env.example .env
# Fill in MONGODB_URI, REDIS_URL, UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN,
# JWT_ACCESS_SECRET, JWT_REFRESH_SECRET, ENCRYPTION_KEY, GEMINI_API_KEY, and OAuth keys.

npm install
npm run seed
npm run dev         # Starts Express API on http://localhost:5000
npm run dev:worker  # Starts BullMQ background worker in a separate terminal
```

### 2. Frontend
```bash
cd frontend
npm install
npm run dev         # Starts Vite on http://localhost:5173 (proxies /api and /socket.io to :5000)
```

---

## Verification & Test Scripts

```bash
cd backend
npm run typecheck      # TypeScript typecheck (tsc --noEmit)
npm run build          # Production backend build
npm run test:phase1    # Env, Gemini, Encryption, Models, Live MongoDB & BullMQ/Redis checks
npm run test:features  # Agent 02/03, Gemini 503/Schema retries, Google Sign-In, Timetable checks
npm test               # End-to-end DB + API integration suite (verifyAll.ts)

cd ../frontend
   npm run build          # TypeScript + Vite production build
   ```

   ---

## Seeded Demo Accounts
- **Super Admin:** `superadmin@college.edu` / `Admin@1234`
- **Department Admin (AI & DS):** `hod.aids@college.edu` / `Admin@1234`
- **Teacher (Arun Kumar):** `arun@college.edu` / `Teacher@1234`
- **Teacher (Priya Sharma):** `priya@college.edu` / `Teacher@1234`

---

## Documentation
- [IMPLEMENTATION_REPORT.md](IMPLEMENTATION_REPORT.md)
- [FINAL_TEST_REPORT.md](FINAL_TEST_REPORT.md)
- [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md)
- [UPDATED_API_DOCUMENTATION.md](UPDATED_API_DOCUMENTATION.md)
- [docs/](docs/)
