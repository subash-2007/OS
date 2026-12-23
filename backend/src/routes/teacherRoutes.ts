import { Router } from 'express';
import {
  chatWithAssistant,
  getCalendarConflicts,
  getRecommendedTask,
  listAssistantSessions,
  removeAssistantSession,
  reprocessDocument,
  triggerCalendarSync,
} from '../controllers/agentFeatureController';
import {
  approveRequest,
  deleteApprovalRequest,
  editAndApproveRequest,
  listMyApprovals,
  rejectRequest,
} from '../controllers/approvalController';
import {
  addSelectedDocumentEvents,
  addSelectedDocumentTasks,
  confirmMyPersonalTimetable,
  createPersonalCalendarEvent,
  createPersonalTask,
  deleteMyPersonalTimetable,
  deletePersonalCalendarEvent,
  getMyNotificationPreferences,
  getMyPersonalTimetable,
  toggleCircularAction,
  updateMyNotificationPreferences,
  uploadMyPersonalTimetable,
} from '../controllers/v3FeatureController';
import { downloadCalendarSourceDocument } from '../controllers/academicController';
import {
  askDocumentQuestionHandler,
  deleteMyDocument,
  downloadMyDocument,
  getDocumentAnalysis,
  getDocumentStatus,
  listCirculars,
  listMyDocuments,
  processOrRetryDocument,
  updateCircularStatus,
  uploadDocuments,
  uploadMiddleware,
} from '../controllers/circularDocumentController';
import {
  connectMyEmailAccount,
  disconnectMyEmailAccount,
  listMyEmailAccounts,
  listMyEmails,
  syncMyEmailAccount,
} from '../controllers/emailController';
import {
  getMyCalendar,
  getMyTimetable,
  getTeacherAcademicCalendar,
  getTeacherDashboard,
  listMyTasks,
  updateMyTaskAssignment,
} from '../controllers/teacherController';
import { authenticate, authorize } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { updateTaskAssignmentSchema } from '../validators/schemas';

const router = Router();

router.use(authenticate, authorize('TEACHER'));

router.get('/dashboard', getTeacherDashboard);
router.get('/academic-calendar', getTeacherAcademicCalendar);
router.get('/academic-calendar/documents/:docId/file', downloadCalendarSourceDocument);
router.get('/timetable', getMyTimetable);
router.get('/my-calendar', getMyCalendar);
router.get('/tasks', listMyTasks);
router.post('/tasks', createPersonalTask);
router.patch(
  '/tasks/:assignmentId',
  validate(updateTaskAssignmentSchema),
  updateMyTaskAssignment
);

// Phase 4: Email Integration
router.get('/email/accounts', listMyEmailAccounts);
router.post('/email/connect', connectMyEmailAccount);
router.post('/email/accounts/:id/sync', syncMyEmailAccount);
router.post('/email/accounts/:id/disconnect', disconnectMyEmailAccount);
router.get('/email/messages', listMyEmails);

// Phase 5: Circulars & Document Intelligence
router.get('/circulars', listCirculars);
router.patch('/circulars/:id/status', updateCircularStatus);
router.get('/documents', listMyDocuments);
router.post('/documents/upload', uploadMiddleware.array('files', 10), uploadDocuments);
router.get('/documents/:id/status', getDocumentStatus);
router.get('/documents/:id/analysis', getDocumentAnalysis);
router.post('/documents/:id/process', processOrRetryDocument);
router.post('/documents/:id/retry', processOrRetryDocument);
router.post('/documents/:id/reprocess', reprocessDocument);
router.post('/documents/:id/ask', askDocumentQuestionHandler);
router.get('/documents/:id/download', downloadMyDocument);
router.delete('/documents/:id', deleteMyDocument);

// Phase 2-8: Approvals, Priority Recommendation, Calendar Sync & AI Assistant
router.get('/tasks/recommended', getRecommendedTask);
router.get('/approvals', listMyApprovals);
router.post('/approvals/:id/approve', approveRequest);
router.patch('/approvals/:id/edit', editAndApproveRequest);
router.post('/approvals/:id/reject', rejectRequest);
router.delete('/approvals/:id', deleteApprovalRequest);

// v3.0: Personal Timetable Intelligence, Preferences, Calendar Events, Circular Actions & Document Selective Add
router.get('/personal-timetable', getMyPersonalTimetable);
router.post(
  '/personal-timetable/upload',
  uploadMiddleware.single('file'),
  uploadMyPersonalTimetable
);
router.patch('/personal-timetable/:id/confirm', confirmMyPersonalTimetable);
router.delete('/personal-timetable/:id', deleteMyPersonalTimetable);
router.get('/notification-preferences', getMyNotificationPreferences);
router.patch('/notification-preferences', updateMyNotificationPreferences);
router.post('/my-calendar/events', createPersonalCalendarEvent);
router.delete('/my-calendar/events/:id', deletePersonalCalendarEvent);
router.patch('/circulars/:id/actions/:actionIndex', toggleCircularAction);
router.post('/documents/:id/add-tasks', addSelectedDocumentTasks);
router.post('/documents/:id/add-events', addSelectedDocumentEvents);
router.post('/calendar/sync', triggerCalendarSync);
router.get('/calendar/conflicts', getCalendarConflicts);
router.get('/assistant/sessions', listAssistantSessions);
router.post('/assistant/chat', chatWithAssistant);
router.delete('/assistant/sessions/:id', removeAssistantSession);

export default router;
