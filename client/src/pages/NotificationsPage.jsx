import { BellRing, Check, CheckCheck, ExternalLink, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import QuickRemindActions from '../components/QuickRemindActions';
import { usePWA } from '../hooks/usePWA';
import { notificationsApi } from '../services/api';
import {
  formatDateDDMMYYYY,
  NOTIFICATION_TYPE_META,
} from '../utils/formatters';

export default function NotificationsPage() {
  const { notificationPermission, requestNotificationPermission } = usePWA();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [checkFeedback, setCheckFeedback] = useState('');

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const params = statusFilter !== 'all' ? { status: statusFilter } : {};
      const res = await notificationsApi.list(params);
      setNotifications(res.notifications || []);
      setUnreadCount(res.unreadCount || 0);
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const handleRunCheck = async () => {
    setChecking(true);
    setCheckFeedback('');
    try {
      const res = await notificationsApi.runCheck();
      setCheckFeedback(
        `Scanned ${res.checkedCount} active loans — ${res.createdCount} new alert(s) created.`
      );
      if (
        res.createdCount > 0 &&
        typeof Notification !== 'undefined' &&
        Notification.permission === 'granted'
      ) {
        new Notification('LendingPro Due-Date Alert', {
          body: `${res.createdCount} new repayment reminder(s) generated.`,
          icon: '/icons/icon-192.png',
        });
      }
      await loadNotifications();
      window.dispatchEvent(new Event('mlms-alerts-updated'));
    } finally {
      setChecking(false);
    }
  };

  const handleMarkRead = async (id) => {
    await notificationsApi.markRead(id);
    window.dispatchEvent(new Event('mlms-alerts-updated'));
    await loadNotifications();
  };

  const handleMarkAllRead = async () => {
    await notificationsApi.markAllRead();
    window.dispatchEvent(new Event('mlms-alerts-updated'));
    await loadNotifications();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-navy-900">
            Due Date Alerts &amp; Notifications
          </h2>
          <p className="text-sm text-slate-500">
            Automatic 7-day, 5-day, 3-day, 1-day borrower reminders + Not Paid alerts for you
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          {notificationPermission === 'default' && (
            <button
              type="button"
              onClick={requestNotificationPermission}
              className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-800 hover:bg-emerald-100"
            >
              <BellRing className="h-4 w-4" />
              Enable Device Alerts
            </button>
          )}
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-navy-900 hover:bg-slate-50"
            >
              <CheckCheck className="h-4 w-4 text-emerald-600" />
              Mark All Read ({unreadCount})
            </button>
          )}
          <button
            type="button"
            onClick={handleRunCheck}
            disabled={checking}
            className="inline-flex items-center gap-2 rounded-xl bg-navy-900 px-4 py-2 text-sm font-semibold text-white hover:bg-navy-800 disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${checking ? 'animate-spin' : ''}`} />
            {checking ? 'Checking...' : 'Run Due-Date Check Now'}
          </button>
        </div>
      </div>

      {checkFeedback && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          {checkFeedback}
        </div>
      )}

      <div className="flex gap-2">
        {[
          { key: 'all', label: 'All Alerts' },
          { key: 'unread', label: `Unread (${unreadCount})` },
          { key: 'read', label: 'Read' },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setStatusFilter(tab.key)}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
              statusFilter === tab.key
                ? 'bg-navy-900 text-white'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <p className="py-12 text-center text-sm text-slate-500">Loading notifications...</p>
        ) : notifications.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-14 text-center">
            <BellRing className="h-10 w-10 text-slate-300" />
            <p className="mt-3 text-sm font-medium text-slate-600">No notifications in this view.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {notifications.map((n) => {
              const typeMeta =
                NOTIFICATION_TYPE_META[n.notificationType] || NOTIFICATION_TYPE_META.OVERDUE;
              const isUnread = n.status === 'unread';
              return (
                <div
                  key={n._id}
                  className={`flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center ${
                    isUnread ? 'bg-amber-50/30' : ''
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${typeMeta.badgeClass}`}
                      >
                        {typeMeta.label}
                      </span>
                      {isUnread && (
                        <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                          Unread
                        </span>
                      )}
                      <span className="text-xs text-slate-400">
                        {formatDateDDMMYYYY(n.notificationDate)} • {n.notificationId}
                      </span>
                    </div>

                    <p className="text-sm font-medium text-slate-900">{n.message}</p>

                    <div className="flex flex-wrap gap-3 text-[11px] text-slate-500">
                      <span>In-App: Delivered</span>
                      <span>Borrower Email: {n.channels?.borrowerEmail || 'skipped'}</span>
                      {n.channels?.sms && n.channels.sms !== 'skipped' && (
                        <span>Borrower SMS: {n.channels.sms}</span>
                      )}
                      {n.channels?.whatsapp && n.channels.whatsapp !== 'skipped' && (
                        <span>Borrower WhatsApp: {n.channels.whatsapp}</span>
                      )}
                      <span>Your Email: {n.channels?.email || 'skipped'}</span>
                    </div>

                    {(n.emailPreviews?.borrowerUrl || n.emailPreviews?.lenderUrl) && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {n.emailPreviews?.borrowerUrl && (
                          <a
                            href={n.emailPreviews.borrowerUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                          >
                            <ExternalLink className="h-3 w-3" />
                            View Demo Email Sent to Borrower
                          </a>
                        )}
                        {n.emailPreviews?.lenderUrl && (
                          <a
                            href={n.emailPreviews.lenderUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-navy-200 bg-navy-50 px-2.5 py-1 text-[11px] font-semibold text-navy-800 hover:bg-navy-100"
                          >
                            <ExternalLink className="h-3 w-3" />
                            View Demo Email Sent to You
                          </a>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap shrink-0 items-center gap-2">
                    <QuickRemindActions borrower={n.borrower} />
                    {n.borrower?._id && (
                      <Link
                        to={`/borrowers/${n.borrower._id}`}
                        className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-navy-900 hover:bg-slate-50"
                      >
                        View Borrower
                      </Link>
                    )}
                    {isUnread && (
                      <button
                        type="button"
                        onClick={() => handleMarkRead(n._id)}
                        className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Mark Read
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
