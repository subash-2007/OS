import bcrypt from 'bcryptjs';
import { connectDatabase, disconnectDatabase } from '../config/database';
import { AcademicEvent } from '../models/AcademicEvent';
import { AcademicYear } from '../models/AcademicYear';
import { AuditLog } from '../models/AuditLog';
import { CalendarEntry } from '../models/CalendarEntry';
import { ClassSection } from '../models/ClassSection';
import { Department } from '../models/Department';
import { Notification } from '../models/Notification';
import { Semester } from '../models/Semester';
import { Subject } from '../models/Subject';
import { Task } from '../models/Task';
import { TaskAssignment } from '../models/TaskAssignment';
import { TeacherAssignment } from '../models/TeacherAssignment';
import { Timetable } from '../models/Timetable';
import { User } from '../models/User';

async function seed() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Development seed script cannot be executed in production.');
  }
  await connectDatabase();

  console.log('[Seed] Seeding departments...');
  const aidsDept = await Department.findOneAndUpdate(
    { code: 'AIDS' },
    {
      name: 'Artificial Intelligence & Data Science',
      code: 'AIDS',
      description: 'Department of Artificial Intelligence and Data Science',
      status: 'ACTIVE',
    },
    { upsert: true, new: true }
  );

  const adminPasswordHash = await bcrypt.hash('Admin@1234', 12);
  const teacherPasswordHash = await bcrypt.hash('Teacher@1234', 12);

  console.log('[Seed] Seeding Super Admin and Department Admins...');
  const superAdmin = await User.findOneAndUpdate(
    { email: 'superadmin@college.edu' },
    {
      name: 'Dr. Ramesh Krishnan',
      email: 'superadmin@college.edu',
      passwordHash: adminPasswordHash,
      role: 'SUPER_ADMIN',
      departmentId: null,
      employeeId: 'SA-001',
      designation: 'Principal / Platform Administrator',
      phoneNumber: '9876500001',
      whatsappNumber: '9876500001',
      whatsappVerified: true,
      whatsappConsent: true,
      status: 'ACTIVE',
    },
    { upsert: true, new: true }
  );

  const aidsAdmin = await User.findOneAndUpdate(
    { email: 'hod.aids@college.edu' },
    {
      name: 'Dr. Meenakshi Sundaram',
      email: 'hod.aids@college.edu',
      passwordHash: adminPasswordHash,
      role: 'DEPARTMENT_ADMIN',
      departmentId: aidsDept._id,
      employeeId: 'DA-AIDS-01',
      designation: 'Head of Department (AI & DS)',
      phoneNumber: '9876500010',
      whatsappNumber: '9876500010',
      whatsappVerified: true,
      whatsappConsent: true,
      status: 'ACTIVE',
    },
    { upsert: true, new: true }
  );

  console.log('[Seed] Seeding Teachers...');
  const aidsTeachersData = [
    {
      name: 'Arun Kumar',
      email: 'arun@college.edu',
      employeeId: 'FAC-AIDS-101',
      designation: 'Assistant Professor',
      subjects: ['Machine Learning', 'Deep Learning'],
      phoneNumber: '9876543210',
      whatsappNumber: '9876543210',
    },
    {
      name: 'Priya Sharma',
      email: 'priya@college.edu',
      employeeId: 'FAC-AIDS-102',
      designation: 'Associate Professor',
      subjects: ['Data Mining', 'Big Data Analytics'],
      phoneNumber: '9876543211',
      whatsappNumber: '9876543211',
    },
    {
      name: 'Karthik Rajan',
      email: 'karthik@college.edu',
      employeeId: 'FAC-AIDS-103',
      designation: 'Assistant Professor',
      subjects: ['Natural Language Processing', 'Python Programming'],
      phoneNumber: '9876543212',
      whatsappNumber: '9876543212',
    },
    {
      name: 'Divya Nair',
      email: 'divya@college.edu',
      employeeId: 'FAC-AIDS-104',
      designation: 'Assistant Professor',
      subjects: ['Computer Vision', 'Linear Algebra'],
      phoneNumber: '9876543213',
      whatsappNumber: '9876543213',
    },
    {
      name: 'Santhosh Babu',
      email: 'santhosh@college.edu',
      employeeId: 'FAC-AIDS-105',
      designation: 'Professor',
      subjects: ['Artificial Intelligence', 'Reinforcement Learning'],
      phoneNumber: '9876543214',
      whatsappNumber: '9876543214',
    },
  ];

  const aidsTeachers = [];
  for (const t of aidsTeachersData) {
    const teacher = await User.findOneAndUpdate(
      { email: t.email },
      {
        ...t,
        passwordHash: teacherPasswordHash,
        role: 'TEACHER',
        departmentId: aidsDept._id,
        whatsappVerified: true,
        whatsappConsent: true,
        status: 'ACTIVE',
      },
      { upsert: true, new: true }
    );
    aidsTeachers.push(teacher);
  }

  // Seed sample tasks only if none exist yet
  const existingTaskCount = await Task.countDocuments({ departmentId: aidsDept._id });
  if (existingTaskCount === 0 && aidsTeachers.length >= 5) {
    console.log('[Seed] Seeding initial department tasks and independent assignments...');

    const now = new Date();
    const in5Days = new Date(now.getTime() + 5 * 24 * 60 * 60 * 1000);
    const in2Days = new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000);
    const past2Days = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000);

    const courseFileTask = await Task.create({
      title: 'Submit Updated Course Files',
      description:
        'All AI & DS faculty members are requested to submit their updated course files for the current semester to the HOD.',
      category: 'ACADEMIC_SUBMISSION',
      priority: 'HIGH',
      sourceType: 'MANUAL',
      createdBy: aidsAdmin._id,
      departmentId: aidsDept._id,
      startDate: now,
      deadline: in5Days,
      overallStatus: 'IN_PROGRESS',
    });

    const assignmentStatuses: Array<{
      idx: number;
      status: 'COMPLETED' | 'PENDING' | 'IN_PROGRESS';
      progress: number;
      remarks?: string;
    }> = [
      { idx: 0, status: 'COMPLETED', progress: 100, remarks: 'Submitted to HOD office' },
      { idx: 1, status: 'PENDING', progress: 0 },
      { idx: 2, status: 'IN_PROGRESS', progress: 60, remarks: 'Preparing lab manual section' },
      { idx: 3, status: 'PENDING', progress: 0 },
      { idx: 4, status: 'IN_PROGRESS', progress: 40 },
    ];

    for (const item of assignmentStatuses) {
      await TaskAssignment.create({
        taskId: courseFileTask._id,
        teacherId: aidsTeachers[item.idx]._id,
        departmentId: aidsDept._id,
        assignmentStatus: item.status,
        progressPercentage: item.progress,
        completedAt: item.status === 'COMPLETED' ? now : null,
        remarks: item.remarks,
      });
    }

    const questionPaperTask = await Task.create({
      title: 'Internal Assessment I Question Paper Review',
      description: 'Submit moderated IA-1 question papers and marking scheme.',
      category: 'EXAMINATION',
      priority: 'HIGH',
      sourceType: 'MANUAL',
      createdBy: aidsAdmin._id,
      departmentId: aidsDept._id,
      startDate: now,
      deadline: in2Days,
      overallStatus: 'PENDING',
    });

    for (const teacher of aidsTeachers.slice(0, 3)) {
      await TaskAssignment.create({
        taskId: questionPaperTask._id,
        teacherId: teacher._id,
        departmentId: aidsDept._id,
        assignmentStatus: 'PENDING',
        progressPercentage: 0,
      });
    }

    const nbaAuditTask = await Task.create({
      title: 'NBA Criterion 3 Attainment Sheet',
      description: 'Upload CO-PO attainment calculation sheet for previous semester.',
      category: 'DOCUMENTATION',
      priority: 'MEDIUM',
      sourceType: 'MANUAL',
      createdBy: aidsAdmin._id,
      departmentId: aidsDept._id,
      startDate: past2Days,
      deadline: past2Days,
      overallStatus: 'OVERDUE',
    });

    await TaskAssignment.create({
      taskId: nbaAuditTask._id,
      teacherId: aidsTeachers[0]._id,
      departmentId: aidsDept._id,
      assignmentStatus: 'OVERDUE',
      progressPercentage: 25,
    });

    // Seed initial notifications for Arun Kumar
    await Notification.create([
      {
        recipientId: aidsTeachers[0]._id,
        title: 'New Task Assigned',
        message: 'You have been assigned "Internal Assessment I Question Paper Review".',
        notificationType: 'NEW_TASK',
        channel: 'IN_APP',
        relatedEntityType: 'Task',
        relatedEntityId: questionPaperTask._id,
        isRead: false,
      },
      {
        recipientId: aidsTeachers[0]._id,
        title: 'Task Overdue',
        message: '"NBA Criterion 3 Attainment Sheet" has passed its deadline.',
        notificationType: 'OVERDUE_TASK',
        channel: 'IN_APP',
        relatedEntityType: 'Task',
        relatedEntityId: nbaAuditTask._id,
        isRead: false,
      },
    ]);

    await AuditLog.create({
      userId: superAdmin._id,
      action: 'SYSTEM_SEED',
      entityType: 'System',
      newValue: { departments: 2, teachers: 6, tasks: 3 },
    });
  }

  // Seed Phase 2 Academic Management data for AI&DS if none exists
  const existingYearCount = await AcademicYear.countDocuments({ departmentId: aidsDept._id });
  if (existingYearCount === 0 && aidsTeachers.length >= 3) {
    console.log('[Seed] Seeding Phase 2 academic years, semesters, classes, subjects, events, and timetable...');

    const acadYear = await AcademicYear.create({
      name: '2026-2027',
      departmentId: aidsDept._id,
      startDate: new Date('2026-07-01'),
      endDate: new Date('2027-05-31'),
      status: 'ACTIVE',
    });

    const semester = await Semester.create({
      name: 'Even Semester (2026-27)',
      academicYearId: acadYear._id,
      departmentId: aidsDept._id,
      startDate: new Date('2026-12-01'),
      endDate: new Date('2027-04-30'),
      status: 'ACTIVE',
    });

    const class2A = await ClassSection.create({
      className: 'II Year B.Tech AI&DS',
      section: 'A',
      academicYearId: acadYear._id,
      semesterId: semester._id,
      departmentId: aidsDept._id,
    });

    const class3A = await ClassSection.create({
      className: 'III Year B.Tech AI&DS',
      section: 'A',
      academicYearId: acadYear._id,
      semesterId: semester._id,
      departmentId: aidsDept._id,
    });

    const mlSubject = await Subject.create({
      subjectCode: 'AD3401',
      subjectName: 'Machine Learning',
      semesterId: semester._id,
      classId: class2A._id,
      departmentId: aidsDept._id,
    });

    const dlSubject = await Subject.create({
      subjectCode: 'AD3501',
      subjectName: 'Deep Learning',
      semesterId: semester._id,
      classId: class3A._id,
      departmentId: aidsDept._id,
    });

    const dmSubject = await Subject.create({
      subjectCode: 'AD3402',
      subjectName: 'Data Mining',
      semesterId: semester._id,
      classId: class2A._id,
      departmentId: aidsDept._id,
    });

    await TeacherAssignment.create([
      {
        teacherId: aidsTeachers[0]._id,
        subjectId: mlSubject._id,
        classId: class2A._id,
        academicYearId: acadYear._id,
        semesterId: semester._id,
        departmentId: aidsDept._id,
      },
      {
        teacherId: aidsTeachers[0]._id,
        subjectId: dlSubject._id,
        classId: class3A._id,
        academicYearId: acadYear._id,
        semesterId: semester._id,
        departmentId: aidsDept._id,
      },
      {
        teacherId: aidsTeachers[1]._id,
        subjectId: dmSubject._id,
        classId: class2A._id,
        academicYearId: acadYear._id,
        semesterId: semester._id,
        departmentId: aidsDept._id,
      },
    ]);

    const now = new Date();
    const in3Days = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);
    const in7Days = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    const in14Days = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);

    const events = await AcademicEvent.create([
      {
        title: 'AI & DS Faculty Review Meeting',
        description: 'Monthly department academic progress and NBA file verification.',
        category: 'FACULTY_MEETING',
        startDate: in3Days,
        endDate: in3Days,
        startTime: '14:00',
        endTime: '15:30',
        venue: 'AI & DS Seminar Hall',
        targetAudience: 'ALL_FACULTY',
        departmentId: aidsDept._id,
        createdBy: aidsAdmin._id,
        status: 'PUBLISHED',
      },
      {
        title: 'Internal Assessment I',
        description: 'Centralized Internal Assessment I for II and III Year AI&DS.',
        category: 'INTERNAL_EXAM',
        startDate: in7Days,
        endDate: new Date(in7Days.getTime() + 2 * 24 * 60 * 60 * 1000),
        startTime: '09:30',
        endTime: '11:00',
        venue: 'Main Academic Block',
        targetAudience: 'ALL_FACULTY',
        departmentId: aidsDept._id,
        createdBy: aidsAdmin._id,
        status: 'PUBLISHED',
      },
      {
        title: 'Generative AI Faculty Development Program',
        description: 'Hands-on workshop on LLM workflows for academic automation.',
        category: 'FDP',
        startDate: in14Days,
        endDate: in14Days,
        startTime: '10:00',
        endTime: '16:00',
        venue: 'Auditorium B',
        targetAudience: 'ALL_FACULTY',
        departmentId: aidsDept._id,
        createdBy: aidsAdmin._id,
        status: 'PUBLISHED',
      },
    ]);

    for (const ev of events) {
      for (const teacher of aidsTeachers) {
        await CalendarEntry.create({
          title: ev.title,
          description: ev.description,
          teacherId: teacher._id,
          departmentId: aidsDept._id,
          entryType: ev.category === 'FACULTY_MEETING' ? 'FACULTY_MEETING' : 'DEPARTMENT_EVENT',
          sourceType: 'ACADEMIC_EVENT',
          sourceId: ev._id,
          startDate: ev.startDate,
          endDate: ev.endDate,
          startTime: ev.startTime,
          endTime: ev.endTime,
          location: ev.venue,
        });
      }
    }

    await Timetable.create([
      {
        teacherId: aidsTeachers[0]._id,
        subjectId: mlSubject._id,
        classId: class2A._id,
        academicYearId: acadYear._id,
        semesterId: semester._id,
        departmentId: aidsDept._id,
        dayOfWeek: 'MONDAY',
        startTime: '09:00',
        endTime: '09:50',
        classroom: 'Room 301',
        sessionType: 'REGULAR',
      },
      {
        teacherId: aidsTeachers[0]._id,
        subjectId: dlSubject._id,
        classId: class3A._id,
        academicYearId: acadYear._id,
        semesterId: semester._id,
        departmentId: aidsDept._id,
        dayOfWeek: 'MONDAY',
        startTime: '11:00',
        endTime: '11:50',
        classroom: 'Lab 2',
        sessionType: 'REGULAR',
      },
      {
        teacherId: aidsTeachers[0]._id,
        subjectId: mlSubject._id,
        classId: class2A._id,
        academicYearId: acadYear._id,
        semesterId: semester._id,
        departmentId: aidsDept._id,
        dayOfWeek: 'TUESDAY',
        startTime: '10:00',
        endTime: '10:50',
        classroom: 'Room 301',
        sessionType: 'REGULAR',
      },
      {
        teacherId: aidsTeachers[0]._id,
        subjectId: dlSubject._id,
        classId: class3A._id,
        academicYearId: acadYear._id,
        semesterId: semester._id,
        departmentId: aidsDept._id,
        dayOfWeek: 'WEDNESDAY',
        startTime: '09:00',
        endTime: '09:50',
        classroom: 'Room 402',
        sessionType: 'REGULAR',
      },
      {
        teacherId: aidsTeachers[0]._id,
        subjectId: mlSubject._id,
        classId: class2A._id,
        academicYearId: acadYear._id,
        semesterId: semester._id,
        departmentId: aidsDept._id,
        dayOfWeek: 'THURSDAY',
        startTime: '14:00',
        endTime: '14:50',
        classroom: 'Room 301',
        sessionType: 'SUBSTITUTION',
        notes: 'Covering for Dr. Santhosh',
      },
      {
        teacherId: aidsTeachers[0]._id,
        subjectId: dlSubject._id,
        classId: class3A._id,
        academicYearId: acadYear._id,
        semesterId: semester._id,
        departmentId: aidsDept._id,
        dayOfWeek: 'FRIDAY',
        startTime: '10:00',
        endTime: '10:50',
        classroom: 'Lab 2',
        sessionType: 'REGULAR',
      },
    ]);
  }

  console.log('[Seed] Database seeding complete!');
  console.log('--- Demo Credentials ---');
  console.log('Super Admin:      superadmin@college.edu / Admin@1234');
  console.log('Dept Admin (AIDS): hod.aids@college.edu   / Admin@1234');
  console.log('Teacher (Arun):   arun@college.edu       / Teacher@1234');
  console.log('Teacher (Priya):  priya@college.edu      / Teacher@1234');

  await disconnectDatabase();
}

seed().catch((err) => {
  console.error('[Seed] Failed:', err);
  process.exit(1);
});
