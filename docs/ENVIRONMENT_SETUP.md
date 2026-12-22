# Environment Setup — FacultyOS AI v2.0

Copy `backend/.env.example` to `backend/.env` and configure the variables below. **Never commit `.env` or expose backend secrets in `frontend/`.**

| Variable | Required | Description |
|---|---|---|
| `PORT` | Yes (default `5000`) | Express API port |
| `NODE_ENV` | Yes | `development`, `test`, or `production` |
| `MONGODB_URI` | Yes | MongoDB connection string (`teacher_workflow_db`) |
| `JWT_ACCESS_SECRET` | Yes | Min 16+ chars random secret for access tokens |
| `JWT_REFRESH_SECRET` | Yes | Min 16+ chars random secret for refresh tokens |
| `ENCRYPTION_KEY` | Yes (Prod) | 64-char hex or 32-byte base64 key for AES-256-GCM |
| `FRONTEND_URL` | Yes | Vercel/local frontend origin for CORS |
| `DEFAULT_TIMEZONE` | Yes | Default `Asia/Kolkata` |
| `REDIS_URL` | Yes (Workers) | Redis connection URI (e.g. `redis://127.0.0.1:6379` or Render Redis/Upstash `rediss://...`) |
| `WORKER_CONCURRENCY` | Optional | BullMQ worker concurrency (default `5`) |
| `GEMINI_API_KEY` | Yes (AI) | Google Gemini API key |
| `GEMINI_MODEL` | Optional | Default `gemini-2.5-flash` |
| `GEMINI_TIMEOUT_MS` | Optional | Request timeout in ms (default `30000`) |
| `GMAIL_CLIENT_ID` | Phase 4+ | Google Workspace OAuth Client ID |
| `GMAIL_CLIENT_SECRET` | Phase 4+ | Google Workspace OAuth Client Secret |
| `GOOGLE_REDIRECT_URI` | Phase 4+ | OAuth callback URL (`/api/oauth/google/callback`) |
| `WHATSAPP_API_TOKEN` | Phase 7+ | Meta WhatsApp Business Cloud API token |
| `WHATSAPP_PHONE_NUMBER_ID` | Phase 7+ | Meta WhatsApp Phone Number ID |
| `WHATSAPP_WEBHOOK_VERIFY_TOKEN` | Phase 7+ | Meta Webhook verification token |

### Generating a 32-byte `ENCRYPTION_KEY`
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```
