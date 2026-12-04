import { CheckCircle2, Clock, Mail, MessageSquare, Save, Send } from 'lucide-react';
import { useEffect, useState } from 'react';
import { authApi } from '../services/api';

export default function SettingsPage() {
  const [form, setForm] = useState({
    autoSendToBorrowers: true,
    smtpHost: 'smtp.gmail.com',
    smtpPort: '587',
    smtpSecure: false,
    smtpUser: '',
    smtpPass: '',
    twilioAccountSid: '',
    twilioAuthToken: '',
    twilioSmsFrom: '',
    twilioWhatsappFrom: '',
    webhookUrl: '',
    webhookToken: '',
  });
  const [flags, setFlags] = useState({
    hasSmtpPass: false,
    hasTwilioToken: false,
    hasWebhookToken: false,
  });
  const [schedule, setSchedule] = useState({ cron: '0 * * * *', runsOnBoot: true });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testEmail, setTestEmail] = useState('');
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  useEffect(() => {
    authApi
      .getAlertSettings()
      .then((res) => {
        const s = res.settings || {};
        setForm((prev) => ({
          ...prev,
          autoSendToBorrowers: s.autoSendToBorrowers !== false,
          smtpHost: s.smtpHost || 'smtp.gmail.com',
          smtpPort: String(s.smtpPort || 587),
          smtpSecure: Boolean(s.smtpSecure),
          smtpUser: s.smtpUser || '',
          twilioAccountSid: s.twilioAccountSid || '',
          twilioSmsFrom: s.twilioSmsFrom || '',
          twilioWhatsappFrom: s.twilioWhatsappFrom || '',
          webhookUrl: s.webhookUrl || '',
        }));
        setFlags({
          hasSmtpPass: Boolean(s.hasSmtpPass),
          hasTwilioToken: Boolean(s.hasTwilioToken),
          hasWebhookToken: Boolean(s.hasWebhookToken),
        });
        if (res.schedule) setSchedule(res.schedule);
      })
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFeedback({ type: '', text: '' });
    try {
      const res = await authApi.updateAlertSettings({
        ...form,
        smtpPort: Number(form.smtpPort) || 587,
      });
      setFlags({
        hasSmtpPass: Boolean(res.settings.hasSmtpPass),
        hasTwilioToken: Boolean(res.settings.hasTwilioToken),
        hasWebhookToken: Boolean(res.settings.hasWebhookToken),
      });
      setForm((prev) => ({ ...prev, smtpPass: '', twilioAuthToken: '', webhookToken: '' }));
      setFeedback({ type: 'success', text: res.message || 'Auto-alert settings saved.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Failed to save settings.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleTestEmail = async () => {
    setTesting(true);
    setFeedback({ type: '', text: '' });
    try {
      const res = await authApi.testAlertEmail({ testEmail: testEmail.trim() || undefined });
      setFeedback({ type: 'success', text: res.message });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Could not send test email.',
      });
    } finally {
      setTesting(false);
    }
  };

  if (loading) {
    return <div className="py-16 text-center text-sm text-slate-500">Loading alert settings...</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-navy-900">
          Automatic Borrower Alert Settings
        </h2>
        <p className="text-sm text-slate-500">
          Configure automatic background reminders sent to borrowers without manual action
        </p>
      </div>

      {/* Automatic Scheduler Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-emerald-600 p-2 text-white">
            <Clock className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-navy-900">
              Automatic Time &amp; Date Checker is Active
            </p>
            <p className="text-xs text-slate-600">
              The server checks every borrower&apos;s due date automatically ({schedule.cron}
              {schedule.runsOnBoot ? ' + on startup' : ''}) and sends non-duplicate alerts at{' '}
              <strong>7 days</strong>, <strong>5 days</strong>, <strong>3 days</strong>, and{' '}
              <strong>1 day before</strong> due date to borrowers, plus{' '}
              <strong>Not Paid / Overdue</strong> alerts to you if unpaid.
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3 py-1 text-xs font-bold text-white">
          <CheckCircle2 className="h-3.5 w-3.5" />
          Zero-Touch Active
        </span>
      </div>

      {feedback.text && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm font-medium ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-700'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6">
        {/* Email Configuration (Free via Gmail App Password) */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2.5">
              <div className="rounded-xl bg-navy-50 p-2 text-navy-900">
                <Mail className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-navy-900">
                  Automatic Email Reminders (Free via Gmail)
                </h3>
                <p className="text-xs text-slate-500">
                  Automatically sends due-date emails to borrowers who have an email address saved
                </p>
              </div>
            </div>

            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-navy-900">
              <input
                type="checkbox"
                checked={form.autoSendToBorrowers}
                onChange={(e) => setForm({ ...form, autoSendToBorrowers: e.target.checked })}
                className="h-4 w-4 rounded accent-emerald-600"
              />
              Auto-send directly to borrowers
            </label>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                Sender Gmail / SMTP Email
              </label>
              <input
                type="email"
                placeholder="yourname@gmail.com"
                value={form.smtpUser}
                onChange={(e) => setForm({ ...form, smtpUser: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-navy-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                Gmail App Password {flags.hasSmtpPass ? '(Saved • enter to replace)' : ''}
              </label>
              <input
                type="password"
                placeholder={flags.hasSmtpPass ? '••••••••••••••••' : '16-character Google App Password'}
                value={form.smtpPass}
                onChange={(e) => setForm({ ...form, smtpPass: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-navy-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                SMTP Host
              </label>
              <input
                type="text"
                value={form.smtpHost}
                onChange={(e) => setForm({ ...form, smtpHost: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-navy-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                SMTP Port
              </label>
              <input
                type="number"
                value={form.smtpPort}
                onChange={(e) => setForm({ ...form, smtpPort: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-navy-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 p-3.5 text-xs text-slate-600">
            <strong>How to get a free Gmail App Password:</strong> Google Account → Security → turn on
            2-Step Verification → search <em>App passwords</em> → generate a 16-character password and
            paste it above.
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <input
              type="email"
              placeholder="Optional: test recipient email (defaults to your account email)"
              value={testEmail}
              onChange={(e) => setTestEmail(e.target.value)}
              className="w-full max-w-sm rounded-xl border border-slate-200 px-3.5 py-2 text-xs focus:border-navy-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={handleTestEmail}
              disabled={testing}
              className="inline-flex items-center gap-1.5 rounded-xl border border-navy-200 bg-navy-50 px-3.5 py-2 text-xs font-semibold text-navy-900 hover:bg-navy-100 disabled:opacity-60"
            >
              <Send className="h-3.5 w-3.5" />
              {testing ? 'Sending Test...' : 'Send Test Email'}
            </button>
          </div>
        </div>

        {/* Optional SMS / WhatsApp Automation */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
            <div className="rounded-xl bg-emerald-50 p-2 text-emerald-700">
              <MessageSquare className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-navy-900">
                Automatic WhatsApp &amp; SMS (Optional — Twilio / Webhook)
              </h3>
              <p className="text-xs text-slate-500">
                Automatically sends SMS or WhatsApp messages to borrowers&apos; phone numbers
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                Twilio Account SID
              </label>
              <input
                type="text"
                placeholder="ACxxxxxxxxxxxxxxxx"
                value={form.twilioAccountSid}
                onChange={(e) => setForm({ ...form, twilioAccountSid: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-navy-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                Twilio Auth Token {flags.hasTwilioToken ? '(Saved)' : ''}
              </label>
              <input
                type="password"
                placeholder={flags.hasTwilioToken ? '••••••••••••••••' : 'Twilio Auth Token'}
                value={form.twilioAuthToken}
                onChange={(e) => setForm({ ...form, twilioAuthToken: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-navy-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                Twilio SMS From Number
              </label>
              <input
                type="text"
                placeholder="+1234567890"
                value={form.twilioSmsFrom}
                onChange={(e) => setForm({ ...form, twilioSmsFrom: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-navy-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                Twilio WhatsApp From
              </label>
              <input
                type="text"
                placeholder="whatsapp:+14155238886"
                value={form.twilioWhatsappFrom}
                onChange={(e) => setForm({ ...form, twilioWhatsappFrom: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-navy-500 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                Custom WhatsApp / Automation Webhook URL (Optional)
              </label>
              <input
                type="url"
                placeholder="https://hook.your-service.com/send-reminder"
                value={form.webhookUrl}
                onChange={(e) => setForm({ ...form, webhookUrl: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-navy-500 focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving...' : 'Save Automatic Alert Settings'}
          </button>
        </div>
      </form>
    </div>
  );
}
