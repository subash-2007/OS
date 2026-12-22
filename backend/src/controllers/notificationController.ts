import { Response } from 'express';
import { Notification } from '../models/Notification';
import { AuthenticatedRequest } from '../types';
import { AppError, asyncHandler } from '../utils/errors';

export const listMyNotifications = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const notifications = await Notification.find({ recipientId: req.user!._id })
      .sort({ createdAt: -1 })
      .limit(30)
      .lean();

    const unreadCount = await Notification.countDocuments({
      recipientId: req.user!._id,
      isRead: false,
    });

    res.json({
      success: true,
      data: {
        items: notifications,
        unreadCount,
      },
    });
  }
);

export const markNotificationRead = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, recipientId: req.user!._id },
      { isRead: true, readAt: new Date() },
      { new: true }
    );

    if (!notification) {
      throw new AppError('Notification not found', 404, 'NOT_FOUND');
    }

    res.json({ success: true, data: notification });
  }
);

export const markAllNotificationsRead = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    await Notification.updateMany(
      { recipientId: req.user!._id, isRead: false },
      { isRead: true, readAt: new Date() }
    );

    res.json({ success: true, message: 'All notifications marked as read' });
  }
);
