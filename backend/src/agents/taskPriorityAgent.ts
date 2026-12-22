import { Types } from 'mongoose';
import { CalendarEntry } from '../models/CalendarEntry';
import { getGlobalSystemConfig } from '../models/SystemConfig';
import { Task, TaskPriority } from '../models/Task';
import { TaskAssignment } from '../models/TaskAssignment';

export interface PriorityInputs {
  urgencyScore: number; // 0-100
  importanceScore: number; // 0-100
  deadline?: Date | null;
  calendarConflictScore?: number; // 0-100
}

export interface PriorityComputationResult {
  priorityScore: number;
  priority: TaskPriority;
  breakdown: {
    urgency: number;
    importance: number;
    deadlineProximity: number;
    calendarConflict: number;
  };
}

function clamp100(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

/**
 * Normalizes deadline proximity to a 0-100 scale:
 * - Overdue or due today: 100
 * - 1 day: 90
 * - 2-3 days: 75
 * - 4-5 days: 60
 * - 6-7 days: 45
 * - 8-14 days: 30
 * - >14 days or no deadline: 15
 */
export function computeDeadlineProximityScore(deadline?: Date | null, now = new Date()): number {
  if (!deadline) return 15;
  const diffDays = (deadline.getTime() - now.getTime()) / (1000 * 60 * 60 * 24);
  if (diffDays <= 0.5) return 100;
  if (diffDays <= 1.5) return 90;
  if (diffDays <= 3.5) return 75;
  if (diffDays <= 5.5) return 60;
  if (diffDays <= 7.5) return 45;
  if (diffDays <= 14) return 30;
  return 15;
}

export async function computeCalendarConflictScore(
  teacherId: Types.ObjectId,
  eventDate?: Date | null
): Promise<number> {
  if (!eventDate) return 0;
  const dayStart = new Date(eventDate.getFullYear(), eventDate.getMonth(), eventDate.getDate());
  const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000 - 1);

  const count = await CalendarEntry.countDocuments({
    teacherId,
    status: 'ACTIVE',
    startDate: { $lte: dayEnd },
    endDate: { $gte: dayStart },
  });

  if (count >= 3) return 100;
  if (count === 2) return 70;
  if (count === 1) return 40;
  return 0;
}

export function classifyPriorityFromScore(
  score: number,
  thresholds = { critical: 80, high: 60, medium: 40 }
): TaskPriority {
  if (score >= thresholds.critical) return 'CRITICAL';
  if (score >= thresholds.high) return 'HIGH';
  if (score >= thresholds.medium) return 'MEDIUM';
  return 'LOW';
}

export async function computeWeightedPriority(
  inputs: PriorityInputs,
  weightsOverride?: {
    urgency: number;
    importance: number;
    deadlineProximity: number;
    calendarConflict: number;
  },
  thresholdsOverride?: {
    critical: number;
    high: number;
    medium: number;
  }
): Promise<PriorityComputationResult> {
  let weights = weightsOverride;
  let thresholds = thresholdsOverride;

  if (!weights || !thresholds) {
    const cfg = await getGlobalSystemConfig();
    weights = weights ?? cfg.priorityWeights;
    thresholds = thresholds ?? cfg.priorityThresholds;
  }

  const urgency = clamp100(inputs.urgencyScore);
  const importance = clamp100(inputs.importanceScore);
  const deadlineProximity = clamp100(computeDeadlineProximityScore(inputs.deadline));
  const calendarConflict = clamp100(inputs.calendarConflictScore ?? 0);

  const priorityScore = clamp100(
    weights.urgency * urgency +
      weights.importance * importance +
      weights.deadlineProximity * deadlineProximity +
      weights.calendarConflict * calendarConflict
  );

  const priority = classifyPriorityFromScore(priorityScore, thresholds);

  return {
    priorityScore,
    priority,
    breakdown: { urgency, importance, deadlineProximity, calendarConflict },
  };
}

/**
 * Scans active task assignments past deadline and marks them OVERDUE.
 */
export async function detectAndMarkOverdueTasks(): Promise<{ updatedAssignments: number }> {
  const now = new Date();
  const overdueTasks = await Task.find({
    deadline: { $lt: now },
    overallStatus: { $in: ['PENDING', 'IN_PROGRESS'] },
  }).select('_id');

  if (overdueTasks.length === 0) {
    return { updatedAssignments: 0 };
  }

  const taskIds = overdueTasks.map((t) => t._id);
  const res = await TaskAssignment.updateMany(
    {
      taskId: { $in: taskIds },
      assignmentStatus: { $in: ['PENDING', 'IN_PROGRESS'] },
    },
    { $set: { assignmentStatus: 'OVERDUE' } }
  );

  await Task.updateMany(
    { _id: { $in: taskIds }, overallStatus: { $in: ['PENDING', 'IN_PROGRESS'] } },
    { $set: { overallStatus: 'OVERDUE' } }
  );

  return { updatedAssignments: res.modifiedCount };
}

/**
 * Recommends the single highest-priority active task for a teacher.
 */
export async function getRecommendedNextTask(teacherId: Types.ObjectId) {
  const activeAssignments = await TaskAssignment.find({
    teacherId,
    assignmentStatus: { $in: ['PENDING', 'IN_PROGRESS', 'OVERDUE'] },
  })
    .populate('taskId')
    .lean();

  const priorityWeight: Record<string, number> = {
    CRITICAL: 4,
    HIGH: 3,
    MEDIUM: 2,
    LOW: 1,
  };

  const sorted = activeAssignments
    .filter((a) => a.taskId)
    .sort((a, b) => {
      const ta = a.taskId as unknown as {
        priorityScore?: number | null;
        priority: string;
        deadline?: Date | null;
      };
      const tb = b.taskId as unknown as {
        priorityScore?: number | null;
        priority: string;
        deadline?: Date | null;
      };

      const scoreDiff = (tb.priorityScore ?? 0) - (ta.priorityScore ?? 0);
      if (scoreDiff !== 0) return scoreDiff;

      const pDiff = (priorityWeight[tb.priority] ?? 0) - (priorityWeight[ta.priority] ?? 0);
      if (pDiff !== 0) return pDiff;

      const da = ta.deadline ? new Date(ta.deadline).getTime() : Number.MAX_SAFE_INTEGER;
      const db = tb.deadline ? new Date(tb.deadline).getTime() : Number.MAX_SAFE_INTEGER;
      return da - db;
    });

  return sorted[0] ?? null;
}
