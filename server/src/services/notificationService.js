import nodemailer from 'nodemailer';
import env from '../config/env.js';
import Borrower from '../models/Borrower.js';
import Notification from '../models/Notification.js';
import {
  computeLoanStatus,
  formatDisplayDate,
  formatINR,
  formatIsoDate,
  getDaysUntilDue,
  toUtcDate,
} from '../utils/loanCalculator.js';
import { generateShortId } from '../utils/idGenerator.js';

const transporterCache = new Map();
let demoTransporterPromise = null;

async function getDemoTransporter() {
  if (!env.demoEmailPreview || env.nodeEnv === 'test') return null;
  if (!demoTransporterPromise) {
    demoTransporterPromise = nodemailer
      .createTestAccount()
      .then((acc) => ({
        transporter: nodemailer.createTransport({
          host: acc.smtp.host,
          port: acc.smtp.port,
          secure: acc.smtp.secure,
          auth: { user: acc.user, pass: acc.pass },
        }),
        from: `LendingPro Demo <${acc.user}>`,
      }))
      .catch((err) => {
        console.warn('[Demo Email] Could not initialize Ethereal test inbox:', err.message);
        demoTransporterPromise = null;
        return null;
      });
  }
  return demoTransporterPromise;
}

/**
 * Resolve effective SMTP, Twilio, and webhook settings for a borrower's owner,
 * falling back to server environment variables when user-level settings are unset.
 */
export function resolveOwnerDeliveryConfig(owner) {
  const userSettings = owner?.alertSettings || {};

  const smtpHost = userSettings.smtpHost || env.smtp.host || '';
  const smtpPort = Number(userSettings.smtpPort) || env.smtp.port || 587;
  const smtpSecure =
    userSettings.smtpUser && userSettings.smtpPass
      ? Boolean(userSettings.smtpSecure)
      : env.smtp.secure;
  const smtpUser = userSettings.smtpUser || env.smtp.user || '';
  const smtpPass = userSettings.smtpPass || env.smtp.pass || '';
  const smtpFrom = userSettings.smtpUser
    ? `${owner?.name || 'LendingPro'} Alerts <${userSettings.smtpUser}>`
    : env.smtp.from;

  const twilioAccountSid = userSettings.twilioAccountSid || env.twilio.accountSid || '';
  const twilioAuthToken = userSettings.twilioAuthToken || env.twilio.authToken || '';
  const twilioSmsFrom = userSettings.twilioSmsFrom || env.twilio.smsFrom || '';
  const twilioWhatsappFrom = userSettings.twilioWhatsappFrom || env.twilio.whatsappFrom || '';

  const webhookUrl = userSettings.webhookUrl || env.webhook.url || '';
  const webhookToken = userSettings.webhookToken || env.webhook.token || '';

  return {
    autoSendToBorrowers: userSettings.autoSendToBorrowers !== false,
    smtp: { host: smtpHost, port: smtpPort, secure: smtpSecure, user: smtpUser, pass: smtpPass, from: smtpFrom },
    twilio: {
      accountSid: twilioAccountSid,
      authToken: twilioAuthToken,
      smsFrom: twilioSmsFrom,
      whatsappFrom: twilioWhatsappFrom,
    },
    webhook: { url: webhookUrl, token: webhookToken },
  };
}

function getTransporterForConfig(smtp) {
  if (!smtp.host || !smtp.user || !smtp.pass) return null;
  const cacheKey = `${smtp.host}:${smtp.port}:${smtp.secure}:${smtp.user}:${smtp.pass}`;
  if (transporterCache.has(cacheKey)) {
    return transporterCache.get(cacheKey);
  }
  const transporter = nodemailer.createTransport({
    pool: true,
    maxConnections: 3,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
    host: smtp.host,
    port: smtp.port,
    secure: smtp.secure,
    auth: { user: smtp.user, pass: smtp.pass },
  });
  transporterCache.set(cacheKey, transporter);
  return transporter;
}

function parseEmailSender(fromHeader, fallbackEmail) {
  const match = String(fromHeader || '').match(/^(.*?)<([^>]+)>/);
  if (match) {
    return {
      name: match[1].trim().replace(/^["']|["']$/g, '') || 'LendingPro Alerts',
      email: match[2].trim(),
    };
  }
  const email = (fromHeader && fromHeader.includes('@') ? fromHeader.trim() : '') || fallbackEmail || 'alerts@lendingpro.in';
  return { name: 'LendingPro Alerts', email };
}

async function postJsonEmailProvider({ label, url, headers, payload, toEmail, checkJsonError = false }) {
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(payload),
    });
    const bodyText = await res.text().catch(() => '');
    if (!res.ok) {
      console.error(`[${label} Error -> ${toEmail}]`, res.status, bodyText);
      return { status: 'failed', previewUrl: '', error: bodyText || `HTTP ${res.status}` };
    }
    if (checkJsonError && bodyText.trim().startsWith('{')) {
      try {
        const parsed = JSON.parse(bodyText);
        if (parsed.ok === false || parsed.error) {
          const msg = parsed.error || `${label} returned error`;
          console.error(`[${label} Error -> ${toEmail}]`, msg);
          return { status: 'failed', previewUrl: '', error: msg };
        }
      } catch {
        // Ignore non-JSON body on 2xx response
      }
    }
    return { status: 'sent', previewUrl: '' };
  } catch (err) {
    console.error(`[${label} Error -> ${toEmail}]`, err.message);
    return { status: 'failed', previewUrl: '', error: err.message };
  }
}

async function dispatchHttpsEmailApi(smtp, toEmail, subject, textBody) {
  const { webhookUrl, webhookToken, brevoKey, resendKey } = env.emailApi;
  const sender = parseEmailSender(smtp.from, smtp.user);

  if (webhookUrl) {
    return postJsonEmailProvider({
      label: 'Email Webhook',
      url: webhookUrl,
      headers: webhookToken ? { Authorization: `Bearer ${webhookToken}` } : {},
      payload: {
        to: toEmail,
        subject,
        text: textBody,
        from: smtp.from,
        ...(webhookToken ? { token: webhookToken } : {}),
      },
      toEmail,
      checkJsonError: true,
    });
  }

  if (brevoKey) {
    return postJsonEmailProvider({
      label: 'Brevo Email',
      url: 'https://api.brevo.com/v3/smtp/email',
      headers: { 'api-key': brevoKey, Accept: 'application/json' },
      payload: { sender, to: [{ email: toEmail }], subject, textContent: textBody },
      toEmail,
    });
  }

  if (resendKey) {
    return postJsonEmailProvider({
      label: 'Resend Email',
      url: 'https://api.resend.com/emails',
      headers: { Authorization: `Bearer ${resendKey}` },
      payload: { from: `${sender.name} <${sender.email}>`, to: [toEmail], subject, text: textBody },
      toEmail,
    });
  }

  return null;
}

async function dispatchEmailAlert(smtp, toEmail, subject, textBody) {
  if (!toEmail) {
    return { status: 'skipped', previewUrl: '' };
  }

  const httpsResult = await dispatchHttpsEmailApi(smtp, toEmail, subject, textBody);
  if (httpsResult) {
    return httpsResult;
  }

  const transporter = getTransporterForConfig(smtp);
  if (transporter) {
    try {
      await transporter.sendMail({
        from: smtp.from,
        to: toEmail,
        subject,
        text: textBody,
      });
      return { status: 'sent', previewUrl: '' };
    } catch (err) {
      console.error(`[Notification Email Error -> ${toEmail}]`, err.message);
      return { status: 'failed', previewUrl: '', error: err.message };
    }
  }

  const demo = await getDemoTransporter();
  if (!demo) {
    return { status: 'skipped', previewUrl: '' };
  }

  try {
    const info = await demo.transporter.sendMail({
      from: demo.from,
      to: toEmail,
      subject,
      text: textBody,
    });
    const previewUrl = nodemailer.getTestMessageUrl(info) || '';
    if (previewUrl) {
      console.log(`[Demo Email -> ${toEmail}] Preview: ${previewUrl}`);
    }
    return { status: 'demo', previewUrl };
  } catch (err) {
    console.error(`[Demo Email Error -> ${toEmail}]`, err.message);
    return { status: 'failed', previewUrl: '', error: err.message };
  }
}

export async function sendTestEmailAlert(owner, recipientEmail) {
  const config = resolveOwnerDeliveryConfig(owner);
  const hasHttpsEmail = Boolean(
    env.emailApi.webhookUrl || env.emailApi.brevoKey || env.emailApi.resendKey
  );
  const transporter = getTransporterForConfig(config.smtp);
  if (!hasHttpsEmail && !transporter) {
    const err = new Error('Please configure SMTP / Gmail address and App Password first.');
    err.statusCode = 400;
    throw err;
  }
  const result = await dispatchEmailAlert(
    config.smtp,
    recipientEmail,
    'LendingPro Auto-Alert Test Successful',
    `Hello ${owner.name || 'User'},\n\nYour LendingPro automatic due-date email alerts are working! Borrowers with an email address will automatically receive reminders 7 days before, 3 days before, on their due date, and when overdue.`
  );
  if (result.status !== 'sent') {
    const err = new Error(result.error || 'Failed to send test email.');
    err.statusCode = 400;
    throw err;
  }
  return result;
}

export async function sendPasswordResetEmail(user, resetCode) {
  const config = resolveOwnerDeliveryConfig(user);
  const subject = 'LendingPro Password Reset Code';
  const body = `Hello ${user.name || 'User'},\n\nYour LendingPro password reset code is: ${resetCode}\n\nThis code expires in 15 minutes. If you did not request a password reset, you can safely ignore this email.`;
  return dispatchEmailAlert(config.smtp, user.email, subject, body);
}

async function dispatchTwilioMessage(twilio, { to, from, body }) {
  const { accountSid, authToken } = twilio;
  if (!accountSid || !authToken || !from || !to) {
    return 'skipped';
  }
  try {
    const endpoint = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Messages.json`;
    const auth = Buffer.from(`${accountSid}:${authToken}`).toString('base64');
    const form = new URLSearchParams({ To: to, From: from, Body: body });
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      console.error(`[Notification Twilio Error -> ${to}]`, res.status, errText);
      return 'failed';
    }
    return 'sent';
  } catch (err) {
    console.error('[Notification Twilio Error]', err.message);
    return 'failed';
  }
}

async function dispatchMetaWhatsApp({ toPhone, body }) {
  const { token, phoneId, template } = env.whatsappCloud;
  if (!token || !phoneId || !toPhone) {
    return 'skipped';
  }
  const digits = toPhone.replace(/[^\d]/g, '');
  if (!digits) return 'skipped';

  try {
    const payload = template
      ? {
          messaging_product: 'whatsapp',
          to: digits,
          type: 'template',
          template: { name: template, language: { code: 'en' } },
        }
      : {
          messaging_product: 'whatsapp',
          to: digits,
          type: 'text',
          text: { body },
        };

    const res = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(phoneId)}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      console.error('[Meta WhatsApp Cloud Error]', res.status, errText);
      return 'failed';
    }
    return 'sent';
  } catch (err) {
    console.error('[Meta WhatsApp Cloud Error]', err.message);
    return 'failed';
  }
}

async function dispatchWebhookReminder(webhook, payload) {
  if (!webhook.url) return 'skipped';
  try {
    const headers = { 'Content-Type': 'application/json' };
    if (webhook.token) {
      headers.Authorization = `Bearer ${webhook.token}`;
    }
    const res = await fetch(webhook.url, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    return res.ok ? 'sent' : 'failed';
  } catch (err) {
    console.error('[Notification Webhook Error]', err.message);
    return 'failed';
  }
}

function normalizePhone(phone) {
  if (!phone) return '';
  const cleaned = phone.replace(/[^\d+]/g, '');
  if (!cleaned) return '';
  if (cleaned.startsWith('+')) return cleaned;
  if (cleaned.length === 10) return `+91${cleaned}`;
  return `+${cleaned}`;
}

function determineReminderSpec(borrower, referenceDate) {
  const daysUntilDue = getDaysUntilDue(borrower.dueDate, referenceDate);
  const dueIso = formatIsoDate(borrower.dueDate);
  const todayIso = formatIsoDate(referenceDate);
  const dueDisplay = formatDisplayDate(borrower.dueDate);
  const amountText = formatINR(borrower.remainingAmount);
  const lenderName = borrower.owner?.name || 'LendingPro';

  if (daysUntilDue < 0) {
    const overdueDays = Math.abs(daysUntilDue);
    return {
      notificationType: 'OVERDUE',
      reminderKey: `${borrower.borrowerId}:OVERDUE:${todayIso}`,
      subject: `Not Paid Alert: ${borrower.name} has NOT paid (${amountText})`,
      message: `${borrower.name} (${borrower.borrowerId}) has NOT paid ${amountText}. Due date was ${dueDisplay} (overdue by ${overdueDays} day${overdueDays === 1 ? '' : 's'}).`,
      borrowerSubject: `Overdue Repayment Reminder: ${amountText} was due on ${dueDisplay}`,
      borrowerMessage: `Hello ${borrower.name}, your loan repayment of ${amountText} (Ref: ${borrower.borrowerId}) was due on ${dueDisplay} (${overdueDays} day${overdueDays === 1 ? '' : 's'} overdue). Please complete payment at your earliest convenience. - ${lenderName}`,
    };
  }

  if (daysUntilDue === 0) {
    return {
      notificationType: 'DUE_TODAY',
      reminderKey: `${borrower.borrowerId}:DUE_TODAY:${dueIso}`,
      subject: `Payment Due Today: ${borrower.name} (${amountText})`,
      message: `Due today (${dueDisplay}): ${borrower.name} (${borrower.borrowerId}) has ${amountText} due today.`,
      borrowerSubject: `Payment Due Today: ${amountText} (${dueDisplay})`,
      borrowerMessage: `Hello ${borrower.name}, friendly reminder that your loan repayment of ${amountText} (Ref: ${borrower.borrowerId}) is due today (${dueDisplay}). Thank you! - ${lenderName}`,
    };
  }

  if (daysUntilDue === 1) {
    return {
      notificationType: '1_DAY_REMINDER',
      reminderKey: `${borrower.borrowerId}:1_DAY_REMINDER:${dueIso}`,
      subject: `1-Day Due Reminder: ${borrower.name} (${amountText})`,
      message: `Due tomorrow (${dueDisplay}): ${borrower.name} (${borrower.borrowerId}) has ${amountText} remaining (1-day reminder sent to borrower).`,
      borrowerSubject: `Due Tomorrow (${dueDisplay}): Repayment Reminder for ${amountText}`,
      borrowerMessage: `Hello ${borrower.name}, your loan repayment of ${amountText} (Ref: ${borrower.borrowerId}) is due tomorrow (${dueDisplay}). Please arrange payment on time. - ${lenderName}`,
    };
  }

  if (daysUntilDue <= 3) {
    return {
      notificationType: '3_DAY_REMINDER',
      reminderKey: `${borrower.borrowerId}:3_DAY_REMINDER:${dueIso}`,
      subject: `3-Day Due Reminder: ${borrower.name} (${amountText})`,
      message: `Due in ${daysUntilDue} days (${dueDisplay}): ${borrower.name} (${borrower.borrowerId}) has ${amountText} remaining (3-day reminder sent to borrower).`,
      borrowerSubject: `Upcoming Repayment Reminder (${daysUntilDue} days left): ${amountText}`,
      borrowerMessage: `Hello ${borrower.name}, your loan repayment of ${amountText} (Ref: ${borrower.borrowerId}) is due in ${daysUntilDue} days on ${dueDisplay}. Please plan your payment. - ${lenderName}`,
    };
  }

  if (daysUntilDue <= 5) {
    return {
      notificationType: '5_DAY_REMINDER',
      reminderKey: `${borrower.borrowerId}:5_DAY_REMINDER:${dueIso}`,
      subject: `5-Day Due Reminder: ${borrower.name} (${amountText})`,
      message: `Due in ${daysUntilDue} days (${dueDisplay}): ${borrower.name} (${borrower.borrowerId}) has ${amountText} remaining (5-day reminder sent to borrower).`,
      borrowerSubject: `5-Day Repayment Reminder: ${amountText} due on ${dueDisplay}`,
      borrowerMessage: `Hello ${borrower.name}, reminder that your loan repayment of ${amountText} (Ref: ${borrower.borrowerId}) is due in ${daysUntilDue} days on ${dueDisplay}. - ${lenderName}`,
    };
  }

  if (daysUntilDue <= 7) {
    return {
      notificationType: '7_DAY_REMINDER',
      reminderKey: `${borrower.borrowerId}:7_DAY_REMINDER:${dueIso}`,
      subject: `1-Week Due Reminder: ${borrower.name} (${amountText})`,
      message: `Upcoming due in ${daysUntilDue} days (${dueDisplay}): ${borrower.name} (${borrower.borrowerId}) has ${amountText} remaining (1-week reminder sent to borrower).`,
      borrowerSubject: `1-Week Repayment Reminder: ${amountText} due on ${dueDisplay}`,
      borrowerMessage: `Hello ${borrower.name}, reminder that your loan repayment of ${amountText} (Ref: ${borrower.borrowerId}) is due on ${dueDisplay} (in ${daysUntilDue} days). - ${lenderName}`,
    };
  }

  return null;
}

/**
 * Automatically check unpaid loans against referenceDate, update status,
 * create non-duplicate in-app alerts, and dispatch automated Email/SMS/WhatsApp
 * reminders directly to borrowers and the lender.
 */
export async function runDueDateChecks(referenceDateInput = new Date(), ownerId = null) {
  const referenceDate = toUtcDate(referenceDateInput);
  const query = { remainingAmount: { $gt: 0 } };
  if (ownerId) {
    query.owner = ownerId;
  }
  const borrowers = await Borrower.find(query).populate('owner', 'email name alertSettings');

  let statusUpdatedCount = 0;
  const createdNotifications = [];

  for (const borrower of borrowers) {
    const computedStatus = computeLoanStatus({
      remainingAmount: borrower.remainingAmount,
      dueDate: borrower.dueDate,
      referenceDate,
    });

    if (borrower.status !== computedStatus) {
      borrower.status = computedStatus;
      await borrower.save();
      statusUpdatedCount += 1;
    }

    const spec = determineReminderSpec(borrower, referenceDate);
    if (!spec) continue;

    // Deduplicate using unique reminderKey
    const existing = await Notification.findOne({ reminderKey: spec.reminderKey }).lean();
    if (existing) continue;

    const deliveryConfig = resolveOwnerDeliveryConfig(borrower.owner);
    const lenderEmail = borrower.owner?.email || env.adminAlertEmail;
    const emailRes = await dispatchEmailAlert(
      deliveryConfig.smtp,
      lenderEmail,
      spec.subject,
      spec.message
    );

    let borrowerEmailStatus = 'skipped';
    let borrowerPreviewUrl = '';
    let smsStatus = 'skipped';
    let whatsappStatus = 'skipped';

    if (deliveryConfig.autoSendToBorrowers) {
      if (borrower.email) {
        const bEmailRes = await dispatchEmailAlert(
          deliveryConfig.smtp,
          borrower.email,
          spec.borrowerSubject,
          spec.borrowerMessage
        );
        borrowerEmailStatus = bEmailRes.status;
        borrowerPreviewUrl = bEmailRes.previewUrl || '';
      }

      const formattedPhone = normalizePhone(borrower.phone);
      if (formattedPhone) {
        smsStatus = await dispatchTwilioMessage(deliveryConfig.twilio, {
          to: formattedPhone,
          from: deliveryConfig.twilio.smsFrom,
          body: spec.borrowerMessage,
        });
        whatsappStatus = await dispatchTwilioMessage(deliveryConfig.twilio, {
          to: `whatsapp:${formattedPhone}`,
          from: deliveryConfig.twilio.whatsappFrom,
          body: spec.borrowerMessage,
        });

        if (whatsappStatus === 'skipped') {
          whatsappStatus = await dispatchMetaWhatsApp({
            toPhone: formattedPhone,
            body: spec.borrowerMessage,
          });
        }

        if (
          smsStatus === 'skipped' &&
          whatsappStatus === 'skipped' &&
          deliveryConfig.webhook.url
        ) {
          whatsappStatus = await dispatchWebhookReminder(deliveryConfig.webhook, {
            borrowerId: borrower.borrowerId,
            name: borrower.name,
            phone: formattedPhone,
            email: borrower.email || '',
            notificationType: spec.notificationType,
            message: spec.borrowerMessage,
            dueDate: borrower.dueDate,
            remainingAmount: borrower.remainingAmount,
          });
        }
      }
    }

    // Also notify the lender's configured alert phone when a loan is OVERDUE ("has NOT paid")
    const lenderPhone = normalizePhone(env.adminAlertPhone);
    if (spec.notificationType === 'OVERDUE' && lenderPhone) {
      await dispatchTwilioMessage(deliveryConfig.twilio, {
        to: lenderPhone,
        from: deliveryConfig.twilio.smsFrom,
        body: spec.message,
      });
      await dispatchTwilioMessage(deliveryConfig.twilio, {
        to: `whatsapp:${lenderPhone}`,
        from: deliveryConfig.twilio.whatsappFrom,
        body: spec.message,
      });
      await dispatchMetaWhatsApp({
        toPhone: lenderPhone,
        body: spec.message,
      });
      if (deliveryConfig.webhook.url) {
        await dispatchWebhookReminder(deliveryConfig.webhook, {
          targetRole: 'lender',
          phone: lenderPhone,
          borrowerId: borrower.borrowerId,
          name: borrower.name,
          notificationType: spec.notificationType,
          message: spec.message,
          dueDate: borrower.dueDate,
          remainingAmount: borrower.remainingAmount,
        });
      }
    }

    try {
      const created = await Notification.create({
        owner: borrower.owner?._id || borrower.owner,
        notificationId: generateShortId('NTF'),
        borrowerId: borrower.borrowerId,
        borrower: borrower._id,
        notificationType: spec.notificationType,
        notificationDate: referenceDate,
        reminderKey: spec.reminderKey,
        message: spec.message,
        channels: {
          inApp: true,
          email: emailRes.status,
          borrowerEmail: borrowerEmailStatus,
          sms: smsStatus,
          whatsapp: whatsappStatus,
        },
        emailPreviews: {
          lenderUrl: emailRes.previewUrl || '',
          borrowerUrl: borrowerPreviewUrl,
        },
        status: 'unread',
      });
      createdNotifications.push(created);
    } catch (err) {
      if (err.code !== 11000) throw err;
    }
  }

  return {
    checkedCount: borrowers.length,
    statusUpdatedCount,
    createdCount: createdNotifications.length,
    notifications: createdNotifications,
    checkedAt: referenceDate.toISOString(),
  };
}
