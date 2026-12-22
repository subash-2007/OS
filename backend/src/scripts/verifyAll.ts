import assert from 'assert';
import http from 'http';
import { createApp } from '../app';
import { connectDatabase, disconnectDatabase } from '../config/database';

async function request(
  baseUrl: string,
  path: string,
  options: {
    method?: string;
    token?: string;
    body?: unknown;
  } = {}
) {
  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method || 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const json = (await res.json()) as Record<string, unknown>;
  return { status: res.status, json };
}

async function runTests() {
  await connectDatabase();
  const app = createApp();
  const server = http.createServer(app);

  await new Promise<void>((resolve) => {
    server.listen(0, () => resolve());
  });

  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 5099;
  const baseUrl = `http://127.0.0.1:${port}`;

  let passed = 0;
  const check = (name: string, fn: () => Promise<void>) =>
    fn().then(() => {
      passed++;
      console.log(`  [PASS] ${name}`);
    });

  try {
    console.log('[VerifyAll] Running FacultyOS Phase 1-8 integration checks...');

    // 1. Auth & Refresh Token Rotation
    let saToken = '';
    let aidsAdminToken = '';
    let arunToken = '';
    let priyaToken = '';

    await check('Auth: Login for all 3 roles + no passwordHash leak', async () => {
      const sa = await request(baseUrl, '/api/auth/login', {
        method: 'POST',
        body: { email: 'superadmin@college.edu', password: 'Admin@1234' },
      });
      assert.strictEqual(sa.status, 200);
      const saData = sa.json.data as Record<string, unknown>;
      assert.strictEqual((saData.user as Record<string, unknown>).passwordHash, undefined);
      saToken = saData.accessToken as string;

      // Refresh token rotation
      const ref1 = await request(baseUrl, '/api/auth/refresh', {
        method: 'POST',
        body: { refreshToken: saData.refreshToken },
      });
      assert.strictEqual(ref1.status, 200);

      // Reusing old refresh token must fail
      const reuse = await request(baseUrl, '/api/auth/refresh', {
        method: 'POST',
        body: { refreshToken: saData.refreshToken },
      });
      assert.strictEqual(reuse.status, 401);

      const aids = await request(baseUrl, '/api/auth/login', {
        method: 'POST',
        body: { email: 'hod.aids@college.edu', password: 'Admin@1234' },
      });
      aidsAdminToken = (aids.json.data as Record<string, unknown>).accessToken as string;

      const arun = await request(baseUrl, '/api/auth/login', {
        method: 'POST',
        body: { email: 'arun@college.edu', password: 'Teacher@1234' },
      });
      arunToken = (arun.json.data as Record<string, unknown>).accessToken as string;

      const priya = await request(baseUrl, '/api/auth/login', {
        method: 'POST',
        body: { email: 'priya@college.edu', password: 'Teacher@1234' },
      });
      priyaToken = (priya.json.data as Record<string, unknown>).accessToken as string;
    });

    // 2. RBAC & Department Isolation
    await check('RBAC & Department Isolation', async () => {
      const tToAdmin = await request(baseUrl, '/api/department-admin/teachers', {
        token: arunToken,
      });
      assert.strictEqual(tToAdmin.status, 403);

      const tToSuper = await request(baseUrl, '/api/super-admin/dashboard', {
        token: aidsAdminToken,
      });
      assert.strictEqual(tToSuper.status, 403);

      const aidsTeachers = await request(baseUrl, '/api/department-admin/teachers', {
        token: aidsAdminToken,
      });
      assert.strictEqual(aidsTeachers.status, 200);
      const aidsItems = (aidsTeachers.json.data as { items: Array<{ email: string }> }).items;
      assert.ok(aidsItems.some((t) => t.email === 'arun@college.edu'));

      // Priya cannot see Arun's synced emails
      const priyaEmails = await request(baseUrl, '/api/teacher/email/messages', {
        token: priyaToken,
      });
      assert.strictEqual(priyaEmails.status, 200);
      assert.strictEqual((priyaEmails.json.data as unknown[]).length, 0);
    });

    // 3. Multi-Teacher Task Assignment & Independent Completion + WhatsApp Reminder Lifecycle
    await check('Multi-Teacher Independent Completion + WhatsApp Reminders + Duplicate Check', async () => {
      const aidsTeachers = await request(baseUrl, '/api/department-admin/teachers', {
        token: aidsAdminToken,
      });
      const items = (aidsTeachers.json.data as { items: Array<{ _id: string; email: string }> })
        .items;
      const arun = items.find((t) => t.email === 'arun@college.edu')!;
      const priya = items.find((t) => t.email === 'priya@college.edu')!;

      const uniqueTitle = `E2E Multi-Teacher Task ${Date.now()}`;
      const deadline = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

      const created = await request(baseUrl, '/api/department-admin/tasks', {
        method: 'POST',
        token: aidsAdminToken,
        body: {
          title: uniqueTitle,
          priority: 'HIGH',
          deadline,
          teacherIds: [arun._id, priya._id],
        },
      });
      assert.strictEqual(created.status, 201);
      const createdData = created.json.data as {
        task: { _id: string };
        assignments: Array<{ _id: string; teacherId: string }>;
        duplicateDetected: boolean;
      };
      assert.strictEqual(createdData.duplicateDetected, false);
      assert.strictEqual(createdData.assignments.length, 2);

      // Duplicate check
      const dup = await request(baseUrl, '/api/department-admin/tasks', {
        method: 'POST',
        token: aidsAdminToken,
        body: {
          title: uniqueTitle,
          deadline,
          teacherIds: [arun._id],
        },
      });
      assert.strictEqual((dup.json.data as { duplicateDetected: boolean }).duplicateDetected, true);

      // Arun completes his assignment; Priya's must remain PENDING
      const arunAssign = createdData.assignments.find((a) => a.teacherId === arun._id)!;
      const compRes = await request(baseUrl, `/api/teacher/tasks/${arunAssign._id}`, {
        method: 'PATCH',
        token: arunToken,
        body: { assignmentStatus: 'COMPLETED', progressPercentage: 100 },
      });
      assert.strictEqual(compRes.status, 200);

      const priyaTasks = await request(baseUrl, '/api/teacher/tasks', { token: priyaToken });
      const priyaAssign = (
        priyaTasks.json.data as Array<{ taskId: { _id: string }; assignmentStatus: string }>
      ).find((a) => a.taskId._id === createdData.task._id);
      assert.strictEqual(priyaAssign?.assignmentStatus, 'PENDING');

      // Verify Arun's reminder jobs were CANCELLED while Priya's remain SCHEDULED
      const jobsRes = await request(baseUrl, '/api/department-admin/notification-jobs', {
        token: aidsAdminToken,
      });
      const jobs = (
        jobsRes.json.data as Array<{
          taskId: { _id: string };
          teacherId: { _id: string };
          status: string;
        }>
      ).filter((j) => j.taskId._id === createdData.task._id);

      const arunJobs = jobs.filter((j) => j.teacherId._id === arun._id);
      const priyaJobs = jobs.filter((j) => j.teacherId._id === priya._id);
      assert.strictEqual(arunJobs.length, 5);
      assert.ok(arunJobs.every((j) => j.status === 'CANCELLED'));
      assert.strictEqual(priyaJobs.length, 5);
      assert.ok(priyaJobs.every((j) => j.status === 'SCHEDULED'));
    });

    // 4. Timetable Conflict Detection & Unified My Calendar
    await check('Timetable Conflict Detection (409) & Unified My Calendar', async () => {
      const years = await request(baseUrl, '/api/department-admin/academic-years', {
        token: aidsAdminToken,
      });
      const sems = await request(baseUrl, '/api/department-admin/semesters', {
        token: aidsAdminToken,
      });
      const teachers = await request(baseUrl, '/api/department-admin/teachers', {
        token: aidsAdminToken,
      });
      const arun = (teachers.json.data as { items: Array<{ _id: string; email: string }> }).items.find(
        (t) => t.email === 'arun@college.edu'
      )!;

      const yearId = (years.json.data as Array<{ _id: string }>)[0]._id;
      const semId = (sems.json.data as Array<{ _id: string }>)[0]._id;

      const baseSlot = await request(baseUrl, '/api/department-admin/timetables', {
        method: 'POST',
        token: aidsAdminToken,
        body: {
          teacherId: arun._id,
          academicYearId: yearId,
          semesterId: semId,
          dayOfWeek: 'SATURDAY',
          startTime: '16:00',
          endTime: '17:00',
        },
      });
      assert.strictEqual(baseSlot.status, 201);
      const baseSlotId = (baseSlot.json.data as { _id: string })._id;

      const conflict = await request(baseUrl, '/api/department-admin/timetables', {
        method: 'POST',
        token: aidsAdminToken,
        body: {
          teacherId: arun._id,
          academicYearId: yearId,
          semesterId: semId,
          dayOfWeek: 'SATURDAY',
          startTime: '16:15',
          endTime: '16:45',
        },
      });
      assert.strictEqual(conflict.status, 409);

      await request(baseUrl, `/api/department-admin/timetables/${baseSlotId}`, {
        method: 'DELETE',
        token: aidsAdminToken,
      });

      const myCal = await request(baseUrl, '/api/teacher/my-calendar', { token: arunToken });
      assert.strictEqual(myCal.status, 200);
      assert.ok((myCal.json.data as unknown[]).length > 0);
    });

    // 5. Super Admin AI Config & Logs
    await check('Super Admin AI Config & Processing Logs', async () => {
      const aiCfg = await request(baseUrl, '/api/super-admin/ai-config', { token: saToken });
      assert.strictEqual(aiCfg.status, 200);
      const aiLogs = await request(baseUrl, '/api/super-admin/ai-logs', { token: saToken });
      assert.strictEqual(aiLogs.status, 200);
    });

    console.log(`\n[VerifyAll] All ${passed} integration test groups passed!`);
  } finally {
    server.close();
    await disconnectDatabase();
  }
}

runTests().catch((err) => {
  console.error('[VerifyAll] FAILED:', err);
  process.exit(1);
});
