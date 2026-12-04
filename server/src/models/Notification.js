import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Admin',
      required: true,
      index: true,
    },
    notificationId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    borrowerId: {
      type: String,
      required: true,
      index: true,
    },
    borrower: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Borrower',
      required: true,
      index: true,
    },
    notificationType: {
      type: String,
      enum: [
        '7_DAY_REMINDER',
        '5_DAY_REMINDER',
        '3_DAY_REMINDER',
        '1_DAY_REMINDER',
        'DUE_TODAY',
        'OVERDUE',
      ],
      required: true,
      index: true,
    },
    notificationDate: {
      type: Date,
      required: true,
      index: true,
    },
    reminderKey: {
      type: String,
      required: true,
      unique: true,
    },
    message: {
      type: String,
      required: true,
      trim: true,
    },
    channels: {
      inApp: { type: Boolean, default: true },
      email: { type: String, enum: ['sent', 'demo', 'skipped', 'failed'], default: 'skipped' },
      borrowerEmail: { type: String, enum: ['sent', 'demo', 'skipped', 'failed'], default: 'skipped' },
      sms: { type: String, enum: ['sent', 'skipped', 'failed'], default: 'skipped' },
      whatsapp: { type: String, enum: ['sent', 'skipped', 'failed'], default: 'skipped' },
    },
    emailPreviews: {
      lenderUrl: { type: String, default: '' },
      borrowerUrl: { type: String, default: '' },
    },
    status: {
      type: String,
      enum: ['unread', 'read'],
      default: 'unread',
      index: true,
    },
  },
  { timestamps: true }
);

const Notification = mongoose.model('Notification', notificationSchema);
export default Notification;
