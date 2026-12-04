import {
  AlertCircle,
  ArrowRight,
  BellRing,
  CalendarClock,
  CheckCircle2,
  IndianRupee,
  Plus,
  Users,
  Wallet,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import BorrowerFormModal from '../components/BorrowerFormModal';
import PaymentModal from '../components/PaymentModal';
import StatCard from '../components/StatCard';
import StatusBadge from '../components/StatusBadge';
import { borrowersApi, dashboardApi, notificationsApi } from '../services/api';
import { formatDateDDMMYYYY, formatINR, NOTIFICATION_TYPE_META } from '../utils/formatters';

export default function DashboardPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [paymentBorrower, setPaymentBorrower] = useState(null);

  const loadDashboard = useCallback(async () => {
    try {
      setError('');
      const res = await dashboardApi.getOverview();
      setData(res);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load dashboard data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleCreateBorrower = async (payload) => {
    await borrowersApi.create(payload);
    window.dispatchEvent(new Event('mlms-alerts-updated'));
    await loadDashboard();
  };

  const handleRecordPayment = async (borrowerId, payload) => {
    await borrowersApi.addPayment(borrowerId, payload);
    window.dispatchEvent(new Event('mlms-alerts-updated'));
    await loadDashboard();
  };

  const handleMarkAlertRead = async (id) => {
    await notificationsApi.markRead(id);
    window.dispatchEvent(new Event('mlms-alerts-updated'));
    await loadDashboard();
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center text-sm font-medium text-slate-500">
        Loading portfolio overview...
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700">
        {error}
      </div>
    );
  }

  const { stats, monthlyChart, statusBreakdown, upcomingBorrowers, overdueBorrowers, recentAlerts } =
    data;

  const nonZeroStatusData = statusBreakdown.filter((item) => item.value > 0);

  return (
    <div className="space-y-6">
      {/* Top Action Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-navy-900">Portfolio Overview</h2>
          <p className="text-sm text-slate-500">
            Real-time lending summary, collections, and repayment due alerts
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link
            to="/borrowers"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-navy-900 hover:bg-slate-50"
          >
            View All Borrowers
            <ArrowRight className="h-4 w-4" />
          </Link>
          <button
            type="button"
            onClick={() => setAddModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700"
          >
            <Plus className="h-4 w-4" />
            Add Borrower
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard
          title="Total Borrowers"
          value={stats.totalBorrowers}
          subtitle={`${stats.paidLoansCount} paid • ${stats.pendingLoansCount + stats.upcomingDuesCount + stats.overduePaymentsCount} active`}
          icon={Users}
          accent="navy"
        />
        <StatCard
          title="Total Money Lent"
          value={formatINR(stats.totalAmountLent)}
          subtitle={`Total payable incl. interest: ${formatINR(stats.totalAmountPayable)}`}
          icon={IndianRupee}
          accent="blue"
        />
        <StatCard
          title="Total Amount Received"
          value={formatINR(stats.totalAmountReceived)}
          subtitle="Collected across all installments"
          icon={CheckCircle2}
          accent="green"
        />
        <StatCard
          title="Total Pending Amount"
          value={formatINR(stats.totalPendingAmount)}
          subtitle="Outstanding balance to collect"
          icon={Wallet}
          accent="navy"
        />
        <StatCard
          title="Upcoming Dues (≤ 7 Days)"
          value={stats.upcomingDuesCount}
          subtitle="Due today or within next 7 days"
          icon={CalendarClock}
          accent="amber"
        />
        <StatCard
          title="Overdue Payments"
          value={stats.overduePaymentsCount}
          subtitle="Past due date with pending balance"
          icon={AlertCircle}
          accent="rose"
        />
      </div>

      {/* Dashboard Due Date Alerts Banner */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
          <div className="flex items-center gap-2.5">
            <div className="rounded-xl bg-amber-50 p-2 text-amber-600">
              <BellRing className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-navy-900">
                Active Due Date Alerts ({stats.unreadNotificationsCount} unread)
              </h3>
              <p className="text-xs text-slate-500">
                Automated 7-day, 3-day, due-date, and overdue reminders
              </p>
            </div>
          </div>
          <Link
            to="/notifications"
            className="text-xs font-semibold text-emerald-600 hover:text-emerald-700"
          >
            Manage All Alerts →
          </Link>
        </div>

        {recentAlerts.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">
            No unread due-date alerts right now. All upcoming reminders are up to date.
          </p>
        ) : (
          <div className="mt-3 divide-y divide-slate-100">
            {recentAlerts.slice(0, 5).map((alert) => {
              const typeMeta =
                NOTIFICATION_TYPE_META[alert.notificationType] ||
                NOTIFICATION_TYPE_META.OVERDUE;
              return (
                <div
                  key={alert._id}
                  className="flex flex-col justify-between gap-2 py-3 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${typeMeta.badgeClass}`}
                      >
                        {typeMeta.label}
                      </span>
                      <span className="text-xs text-slate-400">
                        {formatDateDDMMYYYY(alert.notificationDate)}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-slate-800">{alert.message}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {alert.borrower?._id && (
                      <Link
                        to={`/borrowers/${alert.borrower._id}`}
                        className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-navy-800 hover:bg-slate-50"
                      >
                        View
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => handleMarkAlertRead(alert._id)}
                      className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm lg:col-span-2">
          <h3 className="text-base font-bold text-navy-900">Monthly Lending vs Collection</h3>
          <p className="mb-4 text-xs text-slate-500">
            Comparison of disbursed loan amounts against monthly repayments received
          </p>
          <div className="h-72 w-full">
            {monthlyChart.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-slate-400">
                Add borrowers or payments to view monthly trends.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyChart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748B' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#64748B' }} />
                  <Tooltip formatter={(v) => formatINR(v)} />
                  <Legend />
                  <Bar dataKey="lent" name="Amount Lent" fill="#163567" radius={[6, 6, 0, 0]} />
                  <Bar
                    dataKey="collected"
                    name="Amount Collected"
                    fill="#10B981"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <h3 className="text-base font-bold text-navy-900">Loan Status Breakdown</h3>
          <p className="mb-4 text-xs text-slate-500">Distribution across current loan states</p>
          <div className="h-72 w-full">
            {nonZeroStatusData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-slate-400">
                No borrower records yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={nonZeroStatusData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="45%"
                    innerRadius={55}
                    outerRadius={85}
                    paddingAngle={3}
                  >
                    {nonZeroStatusData.map((entry) => (
                      <Cell key={entry.key} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Upcoming & Overdue Tables */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Overdue Payments */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-navy-900">Overdue Payments</h3>
              <p className="text-xs text-slate-500">Loans past their repayment due date</p>
            </div>
            <Link
              to="/borrowers?status=overdue"
              className="text-xs font-semibold text-rose-600 hover:text-rose-700"
            >
              View All →
            </Link>
          </div>

          {overdueBorrowers.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">No overdue payments.</p>
          ) : (
            <div className="space-y-3">
              {overdueBorrowers.map((b) => (
                <div
                  key={b._id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-100 bg-rose-50/40 p-3.5"
                >
                  <div>
                    <Link
                      to={`/borrowers/${b._id}`}
                      className="font-semibold text-navy-900 hover:underline"
                    >
                      {b.name}
                    </Link>
                    <p className="text-xs text-slate-500">
                      Due: {formatDateDDMMYYYY(b.dueDate)} • {b.phone || 'No phone'}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <p className="text-sm font-bold text-rose-700 tabular-nums">
                        {formatINR(b.remainingAmount)}
                      </p>
                      <StatusBadge status={b.status} />
                    </div>
                    <button
                      type="button"
                      onClick={() => setPaymentBorrower(b)}
                      className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      Pay
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Upcoming Dues */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-navy-900">Upcoming Dues (Next 7 Days)</h3>
              <p className="text-xs text-slate-500">Repayments approaching soon</p>
            </div>
            <Link
              to="/borrowers?status=upcoming"
              className="text-xs font-semibold text-amber-600 hover:text-amber-700"
            >
              View All →
            </Link>
          </div>

          {upcomingBorrowers.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">
              No upcoming dues in the next 7 days.
            </p>
          ) : (
            <div className="space-y-3">
              {upcomingBorrowers.map((b) => (
                <div
                  key={b._id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-100 bg-amber-50/40 p-3.5"
                >
                  <div>
                    <Link
                      to={`/borrowers/${b._id}`}
                      className="font-semibold text-navy-900 hover:underline"
                    >
                      {b.name}
                    </Link>
                    <p className="text-xs text-slate-500">
                      Due: {formatDateDDMMYYYY(b.dueDate)} • {b.phone || 'No phone'}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <p className="text-sm font-bold text-navy-900 tabular-nums">
                        {formatINR(b.remainingAmount)}
                      </p>
                      <StatusBadge status={b.status} />
                    </div>
                    <button
                      type="button"
                      onClick={() => setPaymentBorrower(b)}
                      className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      Pay
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <BorrowerFormModal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        onSubmit={handleCreateBorrower}
      />
      <PaymentModal
        open={Boolean(paymentBorrower)}
        borrower={paymentBorrower}
        onClose={() => setPaymentBorrower(null)}
        onSubmit={handleRecordPayment}
      />
    </div>
  );
}
