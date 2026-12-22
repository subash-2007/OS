# Deployment Guide — FacultyOS AI v3.0 (Vercel + Render + Atlas + Upstash)

**No Docker is used.**

## 1. Database & Redis
- **MongoDB Atlas:** Create cluster, database `teacher_workflow_db`, and whitelist Render egress IPs (or `0.0.0.0/0` with strong credentials).
- **Upstash Redis:** Copy the `rediss://...` TLS URL for `REDIS_URL` and REST credentials for `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`.

## 2. Backend API & Worker on Render
Use `render.yaml` at the repository root:
- **Web Service (`facultyos-api`):** `rootDir: backend`, `buildCommand: npm install && npm run build`, `startCommand: npm run start`, `healthCheckPath: /api/health`.
- **Background Worker (`facultyos-worker`):** `rootDir: backend`, `buildCommand: npm install && npm run build`, `startCommand: npm run start:worker`.
- **Required Env Vars:** `MONGODB_URI`, `REDIS_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `ENCRYPTION_KEY` (64-char hex), `GEMINI_API_KEY`, `GEMINI_MODEL=gemini-3.5-flash-lite`, `GEMINI_FALLBACK_MODEL=gemini-3.5-flash`, `FRONTEND_URL`, `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `WHATSAPP_API_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_WEBHOOK_VERIFY_TOKEN`.

## 3. Frontend on Vercel
- Set root directory to `frontend` (includes `vercel.json` for SPA routing).
- Configure `VITE_API_URL` / proxy rewrites to the Render Web Service URL.
- Build command: `npm run build`, Output directory: `dist`.
