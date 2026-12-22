import { Router } from 'express';
import {
  cancelAcademicEvent,
  createAcademicEvent,
  createAcademicYear,
  createClass,
  createSemester,
  createSubject,
  createTeacherAllocation,
  createTimetableSlot,
  deleteTeacherAllocation,
  deleteTimetableSlot,
  downloadCalendarSourceDocument,
  importOfficialCalendarPdf,
  listAcademicYears,
  listAdminAcademicEvents,
  listCalendarSourceDocuments,
  listClasses,
  listDepartmentTimetable,
  listSemesters,
  listSubjects,
  listTeacherAllocations,
  publishOfficialCalendarEvents,
  updateAcademicEvent,
  updateTimetableSlot,
} from '../controllers/academicController';
import { departmentAnalyticsHandler } from '../controllers/agentFeatureController';
import {
  createOrUpdateCircular,
  listCirculars,
  uploadMiddleware,
} from '../controllers/circularDocumentController';
import {
  createDepartmentTask,
  createDepartmentTeacher,
  getDepartmentAdminDashboard,
  listDepartmentNotificationJobs,
  listDepartmentTasks,
  listDepartmentTeachers,
  updateDepartmentTeacher,
} from '../controllers/departmentAdminController';
import { authenticate, authorize, enforceDepartmentScope } from '../middleware/auth';
import { validate } from '../middleware/validate';
import {
  createTaskSchema,
  createTeacherSchema,
  updateTeacherSchema,
} from '../validators/schemas';

const router = Router();

router.use(authenticate, authorize('DEPARTMENT_ADMIN'), enforceDepartmentScope);

router.get('/dashboard', getDepartmentAdminDashboard);
router.get('/teachers', listDepartmentTeachers);
router.post('/teachers', validate(createTeacherSchema), createDepartmentTeacher);
router.patch('/teachers/:id', validate(updateTeacherSchema), updateDepartmentTeacher);
router.get('/tasks', listDepartmentTasks);
router.post('/tasks', validate(createTaskSchema), createDepartmentTask);

// Phase 2: Academic Management
router.get('/academic-years', listAcademicYears);
router.post('/academic-years', createAcademicYear);
router.get('/semesters', listSemesters);
router.post('/semesters', createSemester);
router.get('/classes', listClasses);
router.post('/classes', createClass);
router.get('/subjects', listSubjects);
router.post('/subjects', createSubject);
router.get('/teacher-assignments', listTeacherAllocations);
router.post('/teacher-assignments', createTeacherAllocation);
router.delete('/teacher-assignments/:id', deleteTeacherAllocation);
router.get('/academic-events', listAdminAcademicEvents);
router.post('/academic-events', createAcademicEvent);
router.patch('/academic-events/:id', updateAcademicEvent);
router.delete('/academic-events/:id', cancelAcademicEvent);
router.post(
  '/academic-calendar/import',
  uploadMiddleware.single('file'),
  importOfficialCalendarPdf
);
router.post('/academic-calendar/publish', publishOfficialCalendarEvents);
router.get('/academic-calendar/documents', listCalendarSourceDocuments);
router.get('/academic-calendar/documents/:docId/file', downloadCalendarSourceDocument);
router.get('/timetables', listDepartmentTimetable);
router.post('/timetables', createTimetableSlot);
router.patch('/timetables/:id', updateTimetableSlot);
router.delete('/timetables/:id', deleteTimetableSlot);

// Phase 5: Circulars
router.get('/circulars', listCirculars);
router.post('/circulars', createOrUpdateCircular);

// Phase 7: Notification Jobs Monitoring
router.get('/notification-jobs', listDepartmentNotificationJobs);
router.get('/analytics', departmentAnalyticsHandler);

export default router;
