import { connectDatabase, disconnectDatabase } from '../config/database';
import { AcademicEvent, AcademicEventCategory } from '../models/AcademicEvent';
import { Department } from '../models/Department';
import { User } from '../models/User';
import { syncAcademicEventToTeachers } from '../services/academicService';

interface OfficialEventDef {
  title: string;
  description?: string;
  category: AcademicEventCategory;
  startDate: string;
  endDate?: string;
  isTentative?: boolean;
}

const OFFICIAL_EVENTS_2026_2027: OfficialEventDef[] = [
  // December 2026
  { title: 'Saturday Holiday', category: 'HOLIDAY', startDate: '2026-12-05' },
  {
    title: 'Reopening of Classes for IV Years',
    category: 'SEMESTER_ACTIVITY',
    startDate: '2026-12-07',
  },
  {
    title: 'Commencement of II Year Classes / HOD Meeting with II Yrs',
    category: 'SEMESTER_ACTIVITY',
    startDate: '2026-12-14',
  },
  { title: 'Saturday Holiday', category: 'HOLIDAY', startDate: '2026-12-19' },
  { title: 'Christmas Holiday', category: 'HOLIDAY', startDate: '2026-12-25' },
  {
    title: 'Winter Vacation for Students and Staffs from 25.12.2026 to 03.01.2027',
    description: 'Winter Vacation (Dec 25, 2026 to Jan 3, 2027)',
    category: 'HOLIDAY',
    startDate: '2026-12-25',
    endDate: '2027-01-03',
  },

  // January 2027
  { title: 'New Year Holiday', category: 'HOLIDAY', startDate: '2027-01-01' },
  { title: 'Saturday Holiday', category: 'HOLIDAY', startDate: '2027-01-02' },
  {
    title: 'Commencement of III Year Classes / HOD Meeting with III Yrs',
    category: 'SEMESTER_ACTIVITY',
    startDate: '2027-01-04',
  },
  { title: 'IV Year Project Review-I', category: 'PROJECT_REVIEW', startDate: '2027-01-09' },
  { title: 'Holiday', category: 'HOLIDAY', startDate: '2027-01-11' },
  { title: 'Holiday', category: 'HOLIDAY', startDate: '2027-01-12' },
  { title: 'Holiday', category: 'HOLIDAY', startDate: '2027-01-13' },
  { title: 'Bogi Holiday', category: 'HOLIDAY', startDate: '2027-01-14' },
  { title: 'Pongal Holiday', category: 'HOLIDAY', startDate: '2027-01-15' },
  { title: 'Tiruvalluvar Day Holiday', category: 'HOLIDAY', startDate: '2027-01-16' },
  { title: 'Uzhavar Thirunal', category: 'HOLIDAY', startDate: '2027-01-17' },
  {
    title: 'Completion of Unit-I Syllabus for II Years',
    category: 'ACADEMIC_ACTIVITY',
    startDate: '2027-01-18',
  },
  {
    title: 'CCM-I for IV Years',
    description: 'Class Committee Meeting I for IV Years',
    category: 'FACULTY_MEETING',
    startDate: '2027-01-19',
  },
  {
    title: 'CCM-I for II Years',
    description: 'Class Committee Meeting I for II Years',
    category: 'FACULTY_MEETING',
    startDate: '2027-01-20',
  },
  {
    title: 'CCM-I for III Years',
    description: 'Class Committee Meeting I for III Years',
    category: 'FACULTY_MEETING',
    startDate: '2027-01-21',
  },
  { title: 'Thai Poosam Holiday', category: 'HOLIDAY', startDate: '2027-01-22' },
  { title: 'Feedback-I-II Years', category: 'ACADEMIC_ACTIVITY', startDate: '2027-01-25' },
  { title: 'Republic Day Holiday', category: 'HOLIDAY', startDate: '2027-01-26' },
  { title: 'Feedback-I-IV Years', category: 'ACADEMIC_ACTIVITY', startDate: '2027-01-27' },
  { title: 'Dhrona 2027', category: 'DEPARTMENT_EVENT', startDate: '2027-01-28' },
  {
    title: 'Thiran 2027',
    category: 'DEPARTMENT_EVENT',
    startDate: '2027-01-29',
    endDate: '2027-01-30',
  },

  // February 2027
  { title: 'Feedback-I-III Years', category: 'ACADEMIC_ACTIVITY', startDate: '2027-02-01' },
  {
    title: 'Completion of Unit I Syllabus for III Years',
    category: 'ACADEMIC_ACTIVITY',
    startDate: '2027-02-02',
  },
  { title: 'III Yr Parents Meeting', category: 'PARENT_MEETING', startDate: '2027-02-06' },
  { title: 'IV Year Project Rev-II', category: 'PROJECT_REVIEW', startDate: '2027-02-13' },
  { title: 'II Yr Parents Meeting', category: 'PARENT_MEETING', startDate: '2027-02-13' },
  {
    title: 'Completion of Unit-II Syllabus for II, III, Yrs',
    category: 'ACADEMIC_ACTIVITY',
    startDate: '2027-02-15',
  },
  {
    title: 'II Years Industrial Visit-Slot-I',
    category: 'INDUSTRIAL_VISIT',
    startDate: '2027-02-19',
  },
  {
    title: 'Saturday Holiday (for students)',
    category: 'HOLIDAY',
    startDate: '2027-02-20',
  },
  {
    title: 'Completion of Syllabus for CIA-I',
    category: 'ACADEMIC_ACTIVITY',
    startDate: '2027-02-25',
  },
  {
    title: 'CIA I and SAT I',
    description: 'Continuous Internal Assessment I and Skill Assessment Test I',
    category: 'INTERNAL_ASSESSMENT',
    startDate: '2027-02-26',
    endDate: '2027-03-04',
  },

  // March 2027
  {
    title: 'II Years Industrial Visit-Slot-II',
    category: 'INDUSTRIAL_VISIT',
    startDate: '2027-03-05',
  },
  { title: 'Saturday Holiday', category: 'HOLIDAY', startDate: '2027-03-06' },
  { title: "Women's Day", category: 'DEPARTMENT_EVENT', startDate: '2027-03-08' },
  { title: 'Ramzan Holiday', category: 'HOLIDAY', startDate: '2027-03-10' },
  { title: 'IV Year Project Review - III', category: 'PROJECT_REVIEW', startDate: '2027-03-13' },
  {
    title: 'Completion of Unit-III Syllabus for II, III Yrs',
    category: 'ACADEMIC_ACTIVITY',
    startDate: '2027-03-15',
  },
  { title: 'Feedback-II-II Years', category: 'ACADEMIC_ACTIVITY', startDate: '2027-03-18' },
  { title: 'Feedback-II-III Years', category: 'ACADEMIC_ACTIVITY', startDate: '2027-03-19' },
  { title: 'Feedback-II-IV Years', category: 'ACADEMIC_ACTIVITY', startDate: '2027-03-20' },
  {
    title: 'CCM-II-II Years',
    description: 'Class Committee Meeting II for II Years',
    category: 'FACULTY_MEETING',
    startDate: '2027-03-22',
  },
  {
    title: 'CCM-II-III Years',
    description: 'Class Committee Meeting II for III Years',
    category: 'FACULTY_MEETING',
    startDate: '2027-03-23',
  },
  {
    title: 'CCM-II-IV Years',
    description: 'Class Committee Meeting II for IV Years',
    category: 'FACULTY_MEETING',
    startDate: '2027-03-24',
  },
  {
    title: 'II Yr-Ind.Visit-Slot III',
    category: 'INDUSTRIAL_VISIT',
    startDate: '2027-03-25',
  },
  { title: 'Good Friday Holiday', category: 'HOLIDAY', startDate: '2027-03-26' },
  { title: 'Holiday', category: 'HOLIDAY', startDate: '2027-03-27' },
  {
    title: 'Completion of Unit-IV Syll. for II & III Yrs',
    category: 'ACADEMIC_ACTIVITY',
    startDate: '2027-03-31',
  },

  // April 2027
  { title: 'Saturday Holiday', category: 'HOLIDAY', startDate: '2027-04-03' },
  { title: 'Telugu New Year Holiday', category: 'HOLIDAY', startDate: '2027-04-07' },
  { title: 'IV Year Project Review-Final', category: 'PROJECT_REVIEW', startDate: '2027-04-10' },
  { title: 'Tamil New Year Holiday', category: 'HOLIDAY', startDate: '2027-04-14' },
  {
    title: 'Completion of Unit-V Syllabus for II, III Yrs',
    category: 'ACADEMIC_ACTIVITY',
    startDate: '2027-04-15',
  },
  {
    title: 'CIA-II and SAT II',
    description: 'Continuous Internal Assessment II and Skill Assessment Test II',
    category: 'INTERNAL_ASSESSMENT',
    startDate: '2027-04-16',
    endDate: '2027-04-22',
  },
  { title: 'Saturday Holiday', category: 'HOLIDAY', startDate: '2027-04-17' },
  { title: 'Mahaveer Jayanthi Holiday', category: 'HOLIDAY', startDate: '2027-04-19' },
  { title: 'Last Working Day', category: 'SEMESTER_ACTIVITY', startDate: '2027-04-24' },
  {
    title: 'Commencement of Practical Exam for II, III & IV Years *',
    description: 'Tentative Date - Circular will be released by the respective in-charges.',
    category: 'EXAMINATION',
    startDate: '2027-04-26',
    isTentative: true,
  },
  {
    title: 'Commencement of Theory Exams for II, III & IV Years *',
    description: 'Tentative Date - Circular will be released by the respective in-charges.',
    category: 'EXAMINATION',
    startDate: '2027-04-30',
    isTentative: true,
  },

  // May 2027
  { title: 'May Day / Sat Holiday', category: 'HOLIDAY', startDate: '2027-05-01' },
  { title: 'Saturday Holiday', category: 'HOLIDAY', startDate: '2027-05-15' },
  { title: 'Bakrid Holiday', category: 'HOLIDAY', startDate: '2027-05-17' },
  {
    title: 'Reopening of ODD Sem 2027-2028',
    category: 'SEMESTER_ACTIVITY',
    startDate: '2027-05-31',
  },

  // June 2027
  { title: 'Saturday Holiday', category: 'HOLIDAY', startDate: '2027-06-05' },
  { title: 'Muharram Holiday', category: 'HOLIDAY', startDate: '2027-06-15' },
  { title: 'Saturday Holiday', category: 'HOLIDAY', startDate: '2027-06-19' },

  // July 2027
  {
    title: 'Saturday',
    description: '1st Saturday Holiday (unless compensated)',
    category: 'HOLIDAY',
    startDate: '2027-07-03',
  },
  { title: 'Saturday Holiday', category: 'HOLIDAY', startDate: '2027-07-17' },
];

async function runImport() {
  await connectDatabase();

  const departments = await Department.find({ status: 'ACTIVE' });
  if (departments.length === 0) {
    throw new Error('No active departments found.');
  }

  let totalSaved = 0;
  let totalSyncedTeachers = 0;
  let tentativeCount = 0;

  for (const dept of departments) {
    const admin =
      (await User.findOne({ departmentId: dept._id, role: 'DEPARTMENT_ADMIN' })) ||
      (await User.findOne({ role: 'SUPER_ADMIN' }));
    if (!admin) continue;

    for (const ev of OFFICIAL_EVENTS_2026_2027) {
      const start = new Date(`${ev.startDate}T00:00:00.000Z`);
      const end = new Date(`${ev.endDate || ev.startDate}T23:59:59.999Z`);

      const existing = await AcademicEvent.findOne({
        departmentId: dept._id,
        title: ev.title,
        startDate: start,
      });

      if (existing) {
        continue;
      }

      const isTentative = Boolean(ev.isTentative);
      if (isTentative) tentativeCount++;

      const created = await AcademicEvent.create({
        title: ev.title,
        originalTitle: ev.title,
        description: ev.description || '',
        category: ev.category,
        startDate: start,
        endDate: end,
        isAllDay: true,
        isTentative,
        academicYear: '2026-2027',
        semester: 'EVEN',
        targetAudience: 'ALL_FACULTY',
        departmentId: dept._id,
        createdBy: admin._id,
        sourceType: 'OFFICIAL_ACADEMIC_CALENDAR',
        sourceDocument: '2026 - 2027 ACADEMIC CALENDAR.pdf',
        verificationStatus: isTentative ? 'PENDING_REVIEW' : 'APPROVED',
        needsDateVerification: isTentative,
        publishedAt: isTentative ? null : new Date(),
        status: isTentative ? 'DRAFT' : 'PUBLISHED',
      });

      totalSaved++;

      if (!isTentative) {
        const syncRes = await syncAcademicEventToTeachers(created, false);
        totalSyncedTeachers = Math.max(totalSyncedTeachers, syncRes.affectedTeacherCount);
      }
    }
  }

  console.log(`[OfficialCalendarImport] Completed!`);
  console.log(`  Events per department in PDF: ${OFFICIAL_EVENTS_2026_2027.length}`);
  console.log(`  New records saved to MongoDB: ${totalSaved}`);
  console.log(`  Tentative entries flagged PENDING_REVIEW: ${tentativeCount}`);
  console.log(`  Max teachers synced in department: ${totalSyncedTeachers}`);

  await disconnectDatabase();
}

runImport().catch((err) => {
  console.error('[OfficialCalendarImport] Failed:', err);
  process.exit(1);
});
