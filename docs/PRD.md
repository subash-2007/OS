# PRODUCT REQUIREMENTS DOCUMENT (PRD)

# FacultyOS AI
## Multi-Agent Academic Workflow Automation Platform

**Tagline:** One Intelligence. Every Academic Workflow.

| Document Information | Details |
|---|---|
| Product Name | FacultyOS AI |
| Product Category | AI-Powered Academic Workflow Automation |
| Product Type | Web-Based Enterprise Application |
| Version | 2.0 |
| Document Type | Product Requirements Document |
| Target Users | Super Admin, Department Admin, Teaching Staff |
| Architecture | MERN + TypeScript + Multi-Agent AI |
| Database | MongoDB (`teacher_workflow_db`) |
| AI Integration | Google Gemini API |
| Communication | WhatsApp Business Cloud API + Email |
| Calendar Integration | Google Calendar / Microsoft Outlook |
| Deployment | Vercel (Frontend) + Render (Backend) |
| Status | Proposed Development Specification |

---

## 1. Executive Summary

FacultyOS AI is an intelligent academic workflow automation platform designed to simplify and automate the daily academic responsibilities of college faculty members.

Traditional academic workflow management involves manually checking emails, reading circulars, identifying deadlines, maintaining calendars, remembering meetings, tracking academic responsibilities, and following up on pending tasks. FacultyOS AI addresses these challenges through a centralized multi-agent artificial intelligence architecture.

**Core Vision:** *Receive Once. Understand Automatically. Organize Intelligently. Remind on Time.*

### Product Objectives
- Automate academic email processing (`@sece.ac.in`).
- Extract actionable information from academic documents (PDF, DOCX, DOC, TXT, PNG, JPG, JPEG, including OCR).
- Reduce manual task creation and automatically identify important deadlines.
- Synchronize academic responsibilities with Google Calendar / Microsoft Outlook.
- Deliver timely WhatsApp and email reminders (5-day, 3-day, 1-day, deadline-day, overdue).
- Improve faculty productivity and provide centralized academic workflow visibility.
- Enable intelligent interaction through an RBAC-aware AI Chat Assistant.

---

## 2. User Roles & Access Control

1. **Super Admin:** Platform-wide authority (departments, users, Department Admins, AI agent configuration, integrations, platform analytics, audit logs, global notification settings, system health).
2. **Department Admin:** Department-scoped authority (teachers, task assignment, department circulars, department analytics, relevant agent activity, department reminders). Strict department isolation.
3. **Teacher / Faculty:** Personal workspace (connect institutional email & personal calendar, upload documents, review/approve/edit/reject AI-extracted tasks, manage personal calendar, update task status, configure WhatsApp preferences, receive reminders, interact with AI Assistant, view personal history). Strict teacher-level privacy isolation.

---

## 3. Multi-Agent AI Architecture

| Agent | Name | Primary Responsibility |
|---|---|---|
| Agent 01 | Document Intelligence Agent | Extract structured data, summaries, and multi-tasks from academic documents (with OCR) |
| Agent 02 | Email Intelligence Agent | Monitor `@sece.ac.in` mailboxes via OAuth, classify emails, extract actions/deadlines, forward attachments |
| Agent 03 | Task & Priority Intelligence Agent | Convert extracted info into structured tasks, compute weighted priority score, detect duplicates/overdue |
| Agent 04 | Calendar & Scheduling Agent | Sync approved events/deadlines to Google Calendar / Outlook, detect conflicts, prevent duplicates |
| Agent 05 | Communication & Reminder Agent | Deliver WhatsApp Business Cloud API, Email, and In-App reminders with retry & auto-cancel |

**Central AI Orchestrator:** Coordinates agent execution, validation, human approval gates, state tracking (`QUEUED`, `PROCESSING`, `COMPLETED`, `FAILED`, `AWAITING_APPROVAL`, `CANCELLED`), duplicate prevention, and error recovery.

---

## 4. Key Functional & Non-Functional Requirements

- **Priority Scoring Formula:** `0.40 * Urgency + 0.30 * Importance + 0.20 * Deadline Proximity + 0.10 * Calendar Conflict` (0–100 scale: 80–100 Critical, 60–79 High, 40–59 Medium, 0–39 Low).
- **Human Approval Workflow:** Mandatory teacher review (`Approve`, `Edit`, `Reject`) with source preview, confidence score, proposed calendar event, and proposed reminder schedule before external calendar/reminder mutations.
- **Reminder Schedule:** 5 days before, 3 days before, 1 day before, deadline day, and overdue notifications (configurable, timezone `Asia/Kolkata`).
- **Out of Scope (v2.0):** Autonomous email replies without approval, autonomous submission of marks/records to external ERPs, unrestricted personal email access.
- **Security & Reliability:** JWT + refresh token rotation, OAuth 2.0, AES-256-GCM encrypted credentials, department/teacher isolation in backend queries, BullMQ + Redis persistent background jobs, idempotent calendar/notification operations, full audit logging.
