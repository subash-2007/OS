import assert from 'assert';
import crypto from 'crypto';
import http from 'http';
import { z } from 'zod';
import {
  documentExtractionSchema,
  splitIntoPageAwareChunks,
} from '../agents/documentAgent';
import { validateFileMagicBytes } from '../services/documentService';
import {
  emailClassificationSchema,
  extractEmailAddress,
  isVerifiedInstitutionalSender,
} from '../agents/emailAgent';
import { timetableExtractionSchema } from '../agents/timetableAgent';
import { formatDailyTimetableWhatsAppMessage } from '../services/personalTimetableService';
import {
  classifyPriorityFromScore,
  computeDeadlineProximityScore,
  computeWeightedPriority,
} from '../agents/taskPriorityAgent';
import { createApp } from '../app';
import { env } from '../config/env';
import {
  GeminiError,
  generateStructuredJson,
  isRetryableGeminiError,
  stripMarkdownJsonFences,
} from '../config/gemini';
import { chatReplySchema } from '../services/aiChatService';
import {
  isGoogleOAuthConfigured,
  verifyGoogleIdTokenPayload,
  verifyOAuthState,
} from '../services/googleOAuthService';

async function run() {
  let passed = 0;
  const check = async (name: string, fn: () => Promise<void> | void) => {
    await fn();
    passed++;
    console.log(`  [PASS] ${name}`);
  };

  console.log('[VerifyAllFeatures] Running FacultyOS AI v2.0 feature checks...');

  // 1. Agent 02: @sece.ac.in institutional sender verification
  await check('Agent 02: @sece.ac.in domain & SPF/DKIM verification', () => {
    const parsed = extractEmailAddress('"Academic Coordinator" <academics@sece.ac.in>');
    assert.strictEqual(parsed.email, 'academics@sece.ac.in');
    assert.strictEqual(isVerifiedInstitutionalSender('academics@sece.ac.in', 'spf=pass'), true);
    assert.strictEqual(isVerifiedInstitutionalSender('dept.aids@sece.ac.in', 'dkim=pass'), true);
    assert.strictEqual(isVerifiedInstitutionalSender('spoof@gmail.com', 'spf=pass'), false);
    assert.strictEqual(isVerifiedInstitutionalSender('academics@sece.ac.in', 'spf=fail'), false);
  });

  // 2. Agent 03: Weighted priority scoring formula (0.40/0.30/0.20/0.10) & classification
  await check('Agent 03: Priority scoring formula & CRITICAL/HIGH/MEDIUM/LOW tiers', async () => {
    const weights = {
      urgency: 0.4,
      importance: 0.3,
      deadlineProximity: 0.2,
      calendarConflict: 0.1,
    };
    const thresholds = { critical: 80, high: 60, medium: 40 };

    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
    assert.strictEqual(computeDeadlineProximityScore(tomorrow), 90);

    const crit = await computeWeightedPriority(
      {
        urgencyScore: 95,
        importanceScore: 90,
        deadline: tomorrow,
        calendarConflictScore: 70,
      },
      weights,
      thresholds
    );
    // 0.4*95 + 0.3*90 + 0.2*90 + 0.1*70 = 38 + 27 + 18 + 7 = 90
    assert.strictEqual(crit.priorityScore, 90);
    assert.strictEqual(crit.priority, 'CRITICAL');

    assert.strictEqual(classifyPriorityFromScore(80, thresholds), 'CRITICAL');
    assert.strictEqual(classifyPriorityFromScore(79, thresholds), 'HIGH');
    assert.strictEqual(classifyPriorityFromScore(60, thresholds), 'HIGH');
    assert.strictEqual(classifyPriorityFromScore(59, thresholds), 'MEDIUM');
    assert.strictEqual(classifyPriorityFromScore(40, thresholds), 'MEDIUM');
    assert.strictEqual(classifyPriorityFromScore(39, thresholds), 'LOW');
  });

  // 3. Google OAuth signed state verification
  await check('Google OAuth: Signed state verification & tamper rejection', () => {
    const payload = { teacherId: 't1', departmentId: 'd1', exp: Date.now() + 60000 };
    const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sig = crypto
      .createHmac('sha256', env.jwtAccessSecret)
      .update(encoded)
      .digest('base64url');
    const validState = `${encoded}.${sig}`;

    const verified = verifyOAuthState(validState);
    assert.strictEqual(verified.teacherId, 't1');
    assert.strictEqual(verified.departmentId, 'd1');

    assert.throws(() => verifyOAuthState(`${encoded}.tampered_sig`));
  });

  // 4. Express App Health, Protected Route Guard & WhatsApp Webhook Verification
  await check('Express App: /api/health, 401 RBAC guard, and 404 handler', async () => {
    const app = createApp();
    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, () => resolve()));
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 5098;
    const baseUrl = `http://127.0.0.1:${port}`;

    try {
      const health = await fetch(`${baseUrl}/api/health`);
      assert.strictEqual(health.status, 200);
      const healthJson = (await health.json()) as { success: boolean; status: string };
      assert.strictEqual(healthJson.success, true);
      assert.strictEqual(healthJson.status, 'OK');

      const unauthApprovals = await fetch(`${baseUrl}/api/teacher/approvals`);
      assert.strictEqual(unauthApprovals.status, 401);

      const unauthAssistant = await fetch(`${baseUrl}/api/teacher/assistant/sessions`);
      assert.strictEqual(unauthAssistant.status, 401);

      const unauthSuperAnalytics = await fetch(`${baseUrl}/api/super-admin/analytics`);
      assert.strictEqual(unauthSuperAnalytics.status, 401);

      const notFound = await fetch(`${baseUrl}/api/non-existent-endpoint`);
      assert.strictEqual(notFound.status, 404);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  // 5. Gemini 503 retry, fallback model, and permanent error non-retry behavior
  await check('Gemini: 503 UNAVAILABLE retry + fallback model + permanent 401 non-retry', async () => {
    const simpleSchema = z.object({ ok: z.boolean() });

    // 5a. Transient 503 on primary -> succeeds on fallback model after retries
    const calls: string[] = [];
    const fallbackRes = await generateStructuredJson({
      systemInstruction: 'test',
      userPrompt: 'test',
      schema: simpleSchema,
      model: 'gemini-3.5-flash-lite',
      fallbackModel: 'gemini-3.5-flash',
      maxRetries: 1,
      _invokeModel: async (modelName) => {
        calls.push(modelName);
        if (modelName === 'gemini-3.5-flash-lite') {
          throw new Error(
            '{"error":{"code":503,"message":"This model is currently experiencing high demand.","status":"UNAVAILABLE"}}'
          );
        }
        return '{"ok":true}';
      },
    });
    assert.strictEqual(fallbackRes.data.ok, true);
    assert.strictEqual(fallbackRes.model, 'gemini-3.5-flash');
    assert.deepStrictEqual(calls, [
      'gemini-3.5-flash-lite',
      'gemini-3.5-flash-lite',
      'gemini-3.5-flash',
    ]);

    // 5b. Permanent 401 error must NOT retry or fallback
    const authCalls: string[] = [];
    let authRejected = false;
    try {
      await generateStructuredJson({
        systemInstruction: 'test',
        userPrompt: 'test',
        schema: simpleSchema,
        model: 'gemini-3.5-flash-lite',
        fallbackModel: 'gemini-3.5-flash',
        maxRetries: 2,
        _invokeModel: async (modelName) => {
          authCalls.push(modelName);
          throw Object.assign(new Error('API key not valid'), { status: 401 });
        },
      });
    } catch (err) {
      authRejected = err instanceof GeminiError && !err.retryable;
    }
    assert.strictEqual(authRejected, true);
    assert.strictEqual(authCalls.length, 1);
    assert.strictEqual(isRetryableGeminiError(new Error('{"error":{"code":503,"status":"UNAVAILABLE"}}')), true);
    assert.strictEqual(isRetryableGeminiError(Object.assign(new Error('Bad request'), { status: 400 })), false);
  });

  // 6. Gemini structured JSON schema validation, normalization, fence stripping & correction retries
  await check('Gemini Schemas: Valid multi-task, fences, nulls, invalid dates, truncated JSON & correction retry', async () => {
    // 6a. Markdown code fence stripping
    const fenced = '```json\n{"answer":"Hello","referencedTitles":null}\n```';
    assert.strictEqual(stripMarkdownJsonFences(fenced), '{"answer":"Hello","referencedTitles":null}');

    const chatParsed = chatReplySchema.parse(JSON.parse(stripMarkdownJsonFences(fenced)));
    assert.strictEqual(chatParsed.answer, 'Hello');
    assert.deepStrictEqual(chatParsed.referencedTitles, []);

    // 6b. Multi-task document with null optional fields & N/A date
    const multiTaskDoc = documentExtractionSchema.parse({
      documentCategory: 'Academic Circular',
      title: 'End Semester Schedule',
      summary: 'Two academic deadlines.',
      department: null,
      tasks: [
        {
          title: 'Submit Question Paper',
          description: null,
          taskCategory: 'EXAMINATION',
          deadline: '2026-12-28',
          urgencyScore: null,
          importanceScore: 90,
        },
        {
          title: 'Lab Evaluation',
          taskCategory: 'ACADEMIC_SUBMISSION',
          deadline: 'N/A',
          urgencyScore: 70,
          importanceScore: 80,
        },
      ],
      confidence: 0.95,
    });
    assert.strictEqual(multiTaskDoc.tasks.length, 2);
    assert.strictEqual(multiTaskDoc.tasks[0].deadline, '2026-12-28');
    assert.strictEqual(multiTaskDoc.tasks[0].urgencyScore, 50);
    assert.strictEqual(multiTaskDoc.tasks[1].deadline, null);

    // 6c. Invalid date & invalid enum must be rejected (never converted to fake defaults)
    const badDate = emailClassificationSchema.safeParse({
      category: 'GENERAL',
      isInstitutionalAcademic: true,
      summary: 'Test',
      actionRequired: true,
      deadline: 'not-a-valid-date',
      confidence: 0.9,
    });
    assert.strictEqual(badDate.success, false);

    const badEnum = emailClassificationSchema.safeParse({
      category: 'FAKE_CATEGORY',
      isInstitutionalAcademic: true,
      summary: 'Test',
      actionRequired: true,
      confidence: 0.9,
    });
    assert.strictEqual(badEnum.success, false);

    // 6d. Truncated JSON -> retried with correctionHint -> succeeds
    let schemaAttempts = 0;
    const recovered = await generateStructuredJson({
      agentName: 'EmailIntelligenceAgent',
      systemInstruction: 'test',
      userPrompt: 'test',
      schema: emailClassificationSchema,
      maxRetries: 0,
      maxSchemaRetries: 1,
      _invokeModel: async (_model, hint) => {
        schemaAttempts++;
        if (schemaAttempts === 1) {
          return '{"category":"GENERAL","summary":"Truncated';
        }
        assert.ok(hint && hint.includes('not valid JSON'));
        return JSON.stringify({
          category: 'IMPORTANT_DEADLINE',
          isInstitutionalAcademic: true,
          summary: 'Recovered summary',
          actionRequired: true,
          confidence: 0.91,
        });
      },
    });
    assert.strictEqual(schemaAttempts, 2);
    assert.strictEqual(recovered.data.summary, 'Recovered summary');

    // 6e. Persistent invalid type exhausts maxSchemaRetries and throws GEMINI_SCHEMA_ERROR with field path
    let schemaErrCode = '';
    let schemaErrMsg = '';
    try {
      await generateStructuredJson({
        agentName: 'EmailIntelligenceAgent',
        systemInstruction: 'test',
        userPrompt: 'test',
        schema: emailClassificationSchema,
        maxRetries: 0,
        maxSchemaRetries: 1,
        _invokeModel: async () =>
          JSON.stringify({
            category: 'GENERAL',
            isInstitutionalAcademic: 'wrong-type',
            summary: 'Test',
            actionRequired: true,
            confidence: 0.9,
          }),
      });
    } catch (err) {
      if (err instanceof GeminiError) {
        schemaErrCode = err.code;
        schemaErrMsg = err.message;
      }
    }
    assert.strictEqual(schemaErrCode, 'GEMINI_SCHEMA_ERROR');
    assert.ok(schemaErrMsg.includes('isInstitutionalAcademic'));
  });

  // 7. Google Sign-In: ID token rejection, login-url endpoint, and disabled integration behavior
  await check('Google Sign-In: Invalid ID token rejection & /api/oauth/google/login-url', async () => {
    let emptyTokenRejected = false;
    try {
      await verifyGoogleIdTokenPayload('');
    } catch (err) {
      emptyTokenRejected = (err as { code?: string })?.code === 'INVALID_ID_TOKEN';
    }
    assert.strictEqual(emptyTokenRejected, true);

    const app = createApp();
    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, () => resolve()));
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 5097;
    const baseUrl = `http://127.0.0.1:${port}`;

    try {
      const res = await fetch(`${baseUrl}/api/oauth/google/login-url`);
      const json = (await res.json()) as {
        success: boolean;
        code?: string;
        data?: { url: string; configured: boolean };
      };
      if (isGoogleOAuthConfigured()) {
        assert.strictEqual(res.status, 200);
        assert.strictEqual(json.success, true);
        assert.ok(json.data?.url.includes('accounts.google.com'));
        assert.ok(json.data?.url.includes('hd=sece.ac.in'));
        assert.ok(json.data?.url.includes('openid'));

        // Invalid token rejected by verifyGoogleIdTokenPayload
        let badJwtRejected = false;
        try {
          await verifyGoogleIdTokenPayload('invalid.jwt.token');
        } catch {
          badJwtRejected = true;
        }
        assert.strictEqual(badJwtRejected, true);
      } else {
        assert.strictEqual(res.status, 503);
        assert.strictEqual(json.code, 'INTEGRATION_NOT_CONFIGURED');
      }
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  // 8. v3.0 Personal Timetable Schema & Daily WhatsApp Formatter
  await check('v3.0 Personal Timetable: Extraction schema & WhatsApp daily summary format', () => {
    const tt = timetableExtractionSchema.parse({
      academicYear: '2026-2027',
      semester: 'Odd',
      entries: [
        {
          dayOfWeek: 'MONDAY',
          startTime: '09:00',
          endTime: '10:00',
          subject: 'Artificial Intelligence',
          classroom: 'Lab 1',
          timetableType: 'LAB',
        },
        {
          dayOfWeek: 'MONDAY',
          startTime: '11:00',
          endTime: '12:00',
          subject: 'Free Period',
          classroom: null,
          timetableType: 'FREE',
        },
      ],
      confidence: 0.93,
    });
    assert.strictEqual(tt.entries.length, 2);

    const msg = formatDailyTimetableWhatsAppMessage({
      dayDisplay: 'Monday',
      classes: tt.entries,
      upcomingDeadlines: [{ title: 'Submit Internal Marks' }],
    });
    assert.ok(msg.includes("FACULTYOS AI — TODAY'S TIMETABLE"));
    assert.ok(msg.includes('09:00–10:00 — Artificial Intelligence — Lab 1'));
    assert.ok(msg.includes("Today's total classes: 1"));
    assert.ok(msg.includes('- Submit Internal Marks'));
  });

  // 9. Document Intelligence Performance, Magic Bytes, Page-Aware Chunking & Rich Schema
  await check('Document Intelligence: Magic-byte validation, page-aware chunking & rich schema', () => {
    // 9a. Magic-byte validation
    assert.strictEqual(validateFileMagicBytes(Buffer.from('%PDF-1.7\n...'), '.pdf'), true);
    assert.strictEqual(validateFileMagicBytes(Buffer.from('MZ\x90\x00exe'), '.pdf'), false);
    assert.strictEqual(validateFileMagicBytes(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), '.png'), true);
    assert.strictEqual(validateFileMagicBytes(Buffer.from('Hello circular text'), '.txt'), true);
    assert.strictEqual(validateFileMagicBytes(Buffer.from([0x00, 0x01, 0x02]), '.txt'), false);

    // 9b. Page-aware chunking preserves [Page N] boundaries
    const longDoc = `[Page 1]\n${'A'.repeat(11000)}\n[Page 2]\n${'B'.repeat(4000)}`;
    const chunks = splitIntoPageAwareChunks(longDoc);
    assert.ok(chunks.length >= 2);
    assert.ok(chunks[0].startsWith('[Page 1]'));

    // 9c. Rich document schema validation
    const parsed = documentExtractionSchema.parse({
      documentCategory: 'Examination Circular',
      documentType: 'Examination Circular',
      title: 'CIA-I Question Paper Submission',
      referenceNumber: 'SECE/EXAM/2026-27/04',
      summary: 'Submit CIA-I question papers to the exam cell.',
      whatDocumentSays: 'Faculty must submit CIA-I papers before Jan 15, 2027.',
      domainClassification: 'Academic',
      urgencyLevel: 'High',
      actionRequired: true,
      deadlineAvailable: true,
      meetingAvailable: false,
      sections: [{ heading: 'Submission Guidelines', explanation: 'Submit via Exam Cell.', pageReference: 'Page 1' }],
      importantDates: [{ date: '2027-01-15', label: 'CIA-I Paper Submission', category: 'Submission deadline', pageReference: 'Page 1' }],
      mandatoryInstructions: ['Submit sealed question papers by 15 Jan 2027'],
      risksAndPriorities: [{ item: 'Late submission delay', severity: 'High', isExplicitlyStated: false }],
      tasks: [
        {
          title: 'Submit CIA question papers',
          description: 'Submit finalized papers to examination cell.',
          taskCategory: 'EXAMINATION',
          deadline: '2027-01-15',
          sourceLocation: 'Page 1',
          urgencyScore: 85,
          importanceScore: 90,
        },
      ],
      confidence: 0.96,
    });
    assert.strictEqual(parsed.sections.length, 1);
    assert.strictEqual(parsed.importantDates.length, 1);
    assert.strictEqual(parsed.mandatoryInstructions.length, 1);
  });

  console.log(`\n[VerifyAllFeatures] Completed: ${passed} passed, 0 failed.`);
}

run().catch((err) => {
  console.error('[VerifyAllFeatures] Failed:', err);
  process.exit(1);
});
