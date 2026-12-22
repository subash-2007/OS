import { Types } from 'mongoose';
import { AgentExecution } from '../models/AgentExecution';
import { ApprovalRequest } from '../models/ApprovalRequest';
import { NotificationLog } from '../models/NotificationLog';
import { TaskAssignment } from '../models/TaskAssignment';
import { getQueuesHealth } from '../queues/queueManager';

export async function getSuperAdminAnalytics() {
  const [execByStatus, approvalsByStatus, notifByChannel, queuesHealth] = await Promise.all([
    AgentExecution.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    ApprovalRequest.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    NotificationLog.aggregate([
      { $group: { _id: { channel: '$channel', status: '$status' }, count: { $sum: 1 } } },
    ]),
    getQueuesHealth(),
  ]);

  return {
    agentExecutions: execByStatus,
    approvals: approvalsByStatus,
    notifications: notifByChannel,
    queues: queuesHealth,
  };
}

export async function getDepartmentAnalytics(departmentId: Types.ObjectId) {
  const [taskStatusBreakdown, teacherWorkload, recentAgentActivity] = await Promise.all([
    TaskAssignment.aggregate([
      { $match: { departmentId } },
      { $group: { _id: '$assignmentStatus', count: { $sum: 1 } } },
    ]),
    TaskAssignment.aggregate([
      { $match: { departmentId } },
      {
        $group: {
          _id: '$teacherId',
          totalAssigned: { $sum: 1 },
          completed: {
            $sum: { $cond: [{ $eq: ['$assignmentStatus', 'COMPLETED'] }, 1, 0] },
          },
          overdue: {
            $sum: { $cond: [{ $eq: ['$assignmentStatus', 'OVERDUE'] }, 1, 0] },
          },
        },
      },
      {
        $lookup: {
          from: 'users',
          localField: '_id',
          foreignField: '_id',
          as: 'teacher',
        },
      },
      { $unwind: { path: '$teacher', preserveNullAndEmptyArrays: true } },
      {
        $project: {
          teacherId: '$_id',
          teacherName: '$teacher.name',
          teacherEmail: '$teacher.email',
          totalAssigned: 1,
          completed: 1,
          overdue: 1,
        },
      },
    ]),
    AgentExecution.find({ departmentId })
      .populate('teacherId', 'name email')
      .sort({ createdAt: -1 })
      .limit(25)
      .lean(),
  ]);

  return {
    taskStatusBreakdown,
    teacherWorkload,
    recentAgentActivity,
  };
}
