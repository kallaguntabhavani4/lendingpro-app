import Notification from '../models/Notification.js';
import { runDueDateChecks } from '../services/notificationService.js';

export async function listNotifications(req, res, next) {
  try {
    const ownerId = req.admin._id;
    const { status, type } = req.query;
    const query = { owner: ownerId };
    if (status && ['unread', 'read'].includes(status)) {
      query.status = status;
    }
    if (type) {
      query.notificationType = type;
    }

    const [notifications, unreadCount] = await Promise.all([
      Notification.find(query)
        .populate('borrower', 'name phone email dueDate remainingAmount amountGiven status borrowerId')
        .sort({ notificationDate: -1, createdAt: -1 })
        .lean(),
      Notification.countDocuments({ owner: ownerId, status: 'unread' }),
    ]);

    res.json({ notifications, unreadCount });
  } catch (err) {
    next(err);
  }
}

export async function markNotificationRead(req, res, next) {
  try {
    const updated = await Notification.findOneAndUpdate(
      { _id: req.params.id, owner: req.admin._id },
      { status: 'read' },
      { new: true }
    );
    if (!updated) {
      return res.status(404).json({ message: 'Notification not found.' });
    }
    res.json({ notification: updated });
  } catch (err) {
    next(err);
  }
}

export async function markAllNotificationsRead(req, res, next) {
  try {
    const result = await Notification.updateMany(
      { owner: req.admin._id, status: 'unread' },
      { status: 'read' }
    );
    res.json({ updatedCount: result.modifiedCount });
  } catch (err) {
    next(err);
  }
}

export async function triggerDueCheck(req, res, next) {
  try {
    const refDate = req.body?.referenceDate ? new Date(req.body.referenceDate) : new Date();
    const summary = await runDueDateChecks(refDate, req.admin._id);
    res.json(summary);
  } catch (err) {
    next(err);
  }
}
