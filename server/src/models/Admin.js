import mongoose from 'mongoose';

const alertSettingsSchema = new mongoose.Schema(
  {
    autoSendToBorrowers: { type: Boolean, default: true },
    smtpHost: { type: String, trim: true, default: 'smtp.gmail.com' },
    smtpPort: { type: Number, default: 587 },
    smtpSecure: { type: Boolean, default: false },
    smtpUser: { type: String, trim: true, default: '' },
    smtpPass: { type: String, default: '' },
    twilioAccountSid: { type: String, trim: true, default: '' },
    twilioAuthToken: { type: String, default: '' },
    twilioSmsFrom: { type: String, trim: true, default: '' },
    twilioWhatsappFrom: { type: String, trim: true, default: '' },
    webhookUrl: { type: String, trim: true, default: '' },
    webhookToken: { type: String, default: '' },
  },
  { _id: false }
);

const adminSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: true,
    },
    role: {
      type: String,
      enum: ['admin', 'user'],
      default: 'user',
    },
    alertSettings: {
      type: alertSettingsSchema,
      default: () => ({}),
    },
    resetCodeHash: {
      type: String,
      default: '',
    },
    resetCodeExpiresAt: {
      type: Date,
      default: null,
    },
    resetAttempts: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

adminSchema.methods.toSafeJSON = function () {
  const s = this.alertSettings || {};
  return {
    id: this._id,
    name: this.name,
    email: this.email,
    role: this.role,
    createdAt: this.createdAt,
    alertConfigured: Boolean((s.smtpUser && s.smtpPass) || (s.twilioAccountSid && s.twilioAuthToken) || s.webhookUrl),
  };
};

adminSchema.methods.toSafeAlertSettings = function () {
  const s = this.alertSettings || {};
  return {
    autoSendToBorrowers: s.autoSendToBorrowers !== false,
    smtpHost: s.smtpHost || 'smtp.gmail.com',
    smtpPort: s.smtpPort || 587,
    smtpSecure: Boolean(s.smtpSecure),
    smtpUser: s.smtpUser || '',
    hasSmtpPass: Boolean(s.smtpPass),
    twilioAccountSid: s.twilioAccountSid || '',
    hasTwilioToken: Boolean(s.twilioAuthToken),
    twilioSmsFrom: s.twilioSmsFrom || '',
    twilioWhatsappFrom: s.twilioWhatsappFrom || '',
    webhookUrl: s.webhookUrl || '',
    hasWebhookToken: Boolean(s.webhookToken),
  };
};

const Admin = mongoose.model('Admin', adminSchema);
export default Admin;
