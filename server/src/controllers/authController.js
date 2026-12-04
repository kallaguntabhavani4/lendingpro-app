import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import env from '../config/env.js';
import Admin from '../models/Admin.js';
import Borrower from '../models/Borrower.js';
import Notification from '../models/Notification.js';
import Payment from '../models/Payment.js';
import { sendPasswordResetEmail, sendTestEmailAlert } from '../services/notificationService.js';
import { validatePasswordStrength } from '../utils/validators.js';

function hashResetCode(code) {
  return crypto.createHash('sha256').update(String(code)).digest('hex');
}

function signAuthToken(user) {
  return jwt.sign(
    { sub: user._id.toString(), email: user.email, role: user.role },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );
}

export async function bootstrapDefaultAdmin() {
  let admin = await Admin.findOne({ email: env.adminEmail.toLowerCase() });
  if (!admin && (await Admin.countDocuments()) === 0) {
    const passwordHash = await bcrypt.hash(env.adminPassword, 12);
    admin = await Admin.create({
      name: env.adminName,
      email: env.adminEmail.toLowerCase(),
      passwordHash,
      role: 'admin',
    });
    console.log(`[Auth] Bootstrapped default admin: ${admin.email}`);
  }

  // Backfill legacy single-tenant records without owner to the primary admin
  if (admin) {
    await Promise.all([
      Borrower.updateMany({ owner: { $exists: false } }, { $set: { owner: admin._id } }),
      Payment.updateMany({ owner: { $exists: false } }, { $set: { owner: admin._id } }),
      Notification.updateMany({ owner: { $exists: false } }, { $set: { owner: admin._id } }),
    ]);
  }
  return admin;
}

export async function register(req, res, next) {
  try {
    const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';

    if (!name || name.length > 100) {
      return res.status(400).json({ message: 'Full name is required (max 100 characters).' });
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ message: 'A valid email address is required.' });
    }
    const pwCheck = validatePasswordStrength(password);
    if (!pwCheck.valid) {
      return res.status(400).json({ message: pwCheck.message });
    }

    const existing = await Admin.findOne({ email });
    if (existing) {
      return res.status(409).json({ message: 'An account with this email already exists.' });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await Admin.create({
      name,
      email,
      passwordHash,
      role: 'user',
    });

    const token = signAuthToken(user);
    res.status(201).json({
      token,
      admin: user.toSafeJSON(),
      user: user.toSafeJSON(),
    });
  } catch (err) {
    next(err);
  }
}

export async function login(req, res, next) {
  try {
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';

    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required.' });
    }

    const admin = await Admin.findOne({ email });
    if (!admin) {
      return res.status(401).json({ message: 'No account found with this email.' });
    }

    const valid = await bcrypt.compare(password, admin.passwordHash);
    if (!valid) {
      return res.status(401).json({ message: 'Wrong password. Please try again.' });
    }

    const token = signAuthToken(admin);

    res.json({
      token,
      admin: admin.toSafeJSON(),
      user: admin.toSafeJSON(),
    });
  } catch (err) {
    next(err);
  }
}

export async function logout(_req, res) {
  res.json({ message: 'Logged out successfully.' });
}

export async function getProfile(req, res) {
  res.json({ admin: req.admin.toSafeJSON() });
}

export async function changePassword(req, res, next) {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        message: 'Current password and new password are required.',
      });
    }
    const pwCheck = validatePasswordStrength(newPassword);
    if (!pwCheck.valid) {
      return res.status(400).json({ message: pwCheck.message });
    }

    const admin = await Admin.findById(req.admin._id);
    const valid = await bcrypt.compare(currentPassword, admin.passwordHash);
    if (!valid) {
      return res.status(400).json({ message: 'Current password is incorrect.' });
    }

    admin.passwordHash = await bcrypt.hash(newPassword, 12);
    await admin.save();

    res.json({ message: 'Password updated successfully.' });
  } catch (err) {
    next(err);
  }
}

export async function getAlertSettings(req, res) {
  res.json({
    settings: req.admin.toSafeAlertSettings(),
    schedule: {
      cron: env.dueCheckCron,
      runsOnBoot: env.runDueCheckOnBoot,
    },
  });
}

export async function updateAlertSettings(req, res, next) {
  try {
    const admin = await Admin.findById(req.admin._id);
    const body = req.body || {};
    const current = admin.alertSettings || {};

    admin.alertSettings = {
      autoSendToBorrowers:
        body.autoSendToBorrowers !== undefined
          ? Boolean(body.autoSendToBorrowers)
          : current.autoSendToBorrowers !== false,
      smtpHost:
        typeof body.smtpHost === 'string' ? body.smtpHost.trim() : current.smtpHost || 'smtp.gmail.com',
      smtpPort: Number(body.smtpPort) || current.smtpPort || 587,
      smtpSecure:
        body.smtpSecure !== undefined ? Boolean(body.smtpSecure) : Boolean(current.smtpSecure),
      smtpUser:
        typeof body.smtpUser === 'string' ? body.smtpUser.trim() : current.smtpUser || '',
      smtpPass:
        typeof body.smtpPass === 'string' && body.smtpPass.trim() !== ''
          ? body.smtpPass.trim()
          : current.smtpPass || '',
      twilioAccountSid:
        typeof body.twilioAccountSid === 'string'
          ? body.twilioAccountSid.trim()
          : current.twilioAccountSid || '',
      twilioAuthToken:
        typeof body.twilioAuthToken === 'string' && body.twilioAuthToken.trim() !== ''
          ? body.twilioAuthToken.trim()
          : current.twilioAuthToken || '',
      twilioSmsFrom:
        typeof body.twilioSmsFrom === 'string'
          ? body.twilioSmsFrom.trim()
          : current.twilioSmsFrom || '',
      twilioWhatsappFrom:
        typeof body.twilioWhatsappFrom === 'string'
          ? body.twilioWhatsappFrom.trim()
          : current.twilioWhatsappFrom || '',
      webhookUrl:
        typeof body.webhookUrl === 'string' ? body.webhookUrl.trim() : current.webhookUrl || '',
      webhookToken:
        typeof body.webhookToken === 'string' && body.webhookToken.trim() !== ''
          ? body.webhookToken.trim()
          : current.webhookToken || '',
    };

    await admin.save();
    res.json({
      settings: admin.toSafeAlertSettings(),
      message: 'Automatic alert settings saved.',
    });
  } catch (err) {
    next(err);
  }
}

export async function testAlertEmail(req, res, next) {
  try {
    const admin = await Admin.findById(req.admin._id);
    const targetEmail =
      (typeof req.body?.testEmail === 'string' && req.body.testEmail.trim()) || admin.email;
    await sendTestEmailAlert(admin, targetEmail);
    res.json({ message: `Test email sent successfully to ${targetEmail}.` });
  } catch (err) {
    next(err);
  }
}

export async function forgotPassword(req, res, next) {
  try {
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ message: 'Please enter a valid email address.' });
    }

    const user = await Admin.findOne({ email });
    let demoPreviewUrl = '';

    if (user) {
      const code = String(crypto.randomInt(100000, 1000000));
      user.resetCodeHash = hashResetCode(code);
      user.resetCodeExpiresAt = new Date(Date.now() + 15 * 60 * 1000);
      user.resetAttempts = 0;
      await user.save();

      const mailRes = await sendPasswordResetEmail(user, code);
      if (env.demoEmailPreview && mailRes.previewUrl) {
        demoPreviewUrl = mailRes.previewUrl;
      }
    }

    res.json({
      message: 'If an account exists for that email, a 6-digit password reset code has been sent.',
      ...(demoPreviewUrl ? { demoPreviewUrl } : {}),
    });
  } catch (err) {
    next(err);
  }
}

export async function resetPassword(req, res, next) {
  try {
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const code = typeof req.body.code === 'string' ? req.body.code.trim() : '';
    const newPassword = typeof req.body.newPassword === 'string' ? req.body.newPassword : '';

    if (!email || !code) {
      return res.status(400).json({ message: 'Email and 6-digit reset code are required.' });
    }

    const pwCheck = validatePasswordStrength(newPassword);
    if (!pwCheck.valid) {
      return res.status(400).json({ message: pwCheck.message });
    }

    const user = await Admin.findOne({ email });
    if (
      !user ||
      !user.resetCodeHash ||
      !user.resetCodeExpiresAt ||
      user.resetCodeExpiresAt.getTime() < Date.now()
    ) {
      return res.status(400).json({ message: 'Reset code is invalid or has expired.' });
    }

    if (user.resetAttempts >= 5) {
      return res.status(429).json({
        message: 'Too many invalid attempts. Please request a new reset code.',
      });
    }

    const candidateBuf = Buffer.from(hashResetCode(code), 'hex');
    const storedBuf = Buffer.from(user.resetCodeHash, 'hex');
    const isMatch =
      candidateBuf.length === storedBuf.length && crypto.timingSafeEqual(candidateBuf, storedBuf);

    if (!isMatch) {
      user.resetAttempts += 1;
      await user.save();
      return res.status(400).json({ message: 'Reset code is invalid or has expired.' });
    }

    user.passwordHash = await bcrypt.hash(newPassword, 12);
    user.resetCodeHash = '';
    user.resetCodeExpiresAt = null;
    user.resetAttempts = 0;
    await user.save();

    res.json({ message: 'Password updated successfully. You can now sign in with your new password.' });
  } catch (err) {
    next(err);
  }
}
