import {
  ArrowLeft,
  Bell,
  CalendarClock,
  CreditCard,
  Mail,
  Pencil,
  Phone,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import BorrowerFormModal from '../components/BorrowerFormModal';
import ConfirmModal from '../components/ConfirmModal';
import PaymentModal from '../components/PaymentModal';
import QuickRemindActions from '../components/QuickRemindActions';
import StatusBadge from '../components/StatusBadge';
import { borrowersApi } from '../services/api';
import {
  formatDateDDMMYYYY,
  formatINR,
  NOTIFICATION_TYPE_META,
} from '../utils/formatters';

export default function BorrowerDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [editOpen, setEditOpen] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await borrowersApi.getOne(id);
      setDetail(res);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load borrower details.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const handleUpdate = async (payload) => {
    await borrowersApi.update(detail.borrower._id, payload);
    await loadDetail();
  };

  const handlePayment = async (borrowerId, payload) => {
    await borrowersApi.addPayment(borrowerId, payload);
    await loadDetail();
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await borrowersApi.remove(detail.borrower._id);
      navigate('/borrowers', { replace: true });
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return <div className="py-16 text-center text-sm text-slate-500">Loading borrower profile...</div>;
  }

  if (error || !detail) {
    return (
      <div className="space-y-4">
        <Link to="/borrowers" className="inline-flex items-center gap-2 text-sm font-semibold text-navy-800">
          <ArrowLeft className="h-4 w-4" />
          Back to Borrowers
        </Link>
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700">
          {error || 'Borrower not found.'}
        </div>
      </div>
    );
  }

  const { borrower, payments, notifications } = detail;
  const progressPct =
    borrower.totalPayable > 0
      ? Math.min(100, Math.round((borrower.amountPaid / borrower.totalPayable) * 100))
      : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            to="/borrowers"
            className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <div className="flex items-center gap-3">
              <h2 className="text-2xl font-bold text-navy-900">{borrower.name}</h2>
              <StatusBadge status={borrower.status} />
            </div>
            <p className="text-xs text-slate-500">
              {borrower.borrowerId} {borrower.phone ? `• ${borrower.phone}` : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <QuickRemindActions borrower={borrower} />
          {borrower.remainingAmount > 0 && (
            <button
              type="button"
              onClick={() => setPaymentOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              <CreditCard className="h-4 w-4" />
              Record Payment
            </button>
          )}
          <button
            type="button"
            onClick={() => setEditOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-navy-900 hover:bg-slate-50"
          >
            <Pencil className="h-4 w-4" />
            Edit
          </button>
          <button
            type="button"
            onClick={() => setDeleteOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-100"
          >
            <Trash2 className="h-4 w-4" />
            Delete
          </button>
        </div>
      </div>

      {/* Loan Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase text-slate-500">Principal Lent</p>
          <p className="mt-1.5 text-xl font-bold text-navy-900 tabular-nums">
            {formatINR(borrower.amountGiven)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Interest: {borrower.interestRate}% p.a. • Total: {formatINR(borrower.totalPayable)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase text-slate-500">Amount Paid</p>
          <p className="mt-1.5 text-xl font-bold text-emerald-600 tabular-nums">
            {formatINR(borrower.amountPaid)}
          </p>
          <p className="mt-1 text-xs text-slate-500">{payments.length} installment(s) recorded</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase text-slate-500">Remaining Balance</p>
          <p className="mt-1.5 text-xl font-bold text-navy-900 tabular-nums">
            {formatINR(borrower.remainingAmount)}
          </p>
          <p className="mt-1 text-xs text-slate-500">{progressPct}% repaid</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase text-slate-500">Repayment Schedule</p>
          <p className="mt-1.5 flex items-center gap-1.5 text-lg font-bold text-navy-900">
            <CalendarClock className="h-4 w-4 text-emerald-600" />
            {formatDateDDMMYYYY(borrower.dueDate)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Given: {formatDateDDMMYYYY(borrower.givenDate)} ({borrower.durationMonths} months)
          </p>
        </div>
      </div>

      {/* Progress & Notes */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between text-sm">
          <span className="font-semibold text-navy-900">Repayment Progress</span>
          <span className="font-bold text-emerald-700">{progressPct}%</span>
        </div>
        <div className="mt-2.5 h-3 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-emerald-600 transition-all"
            style={{ width: `${progressPct}%` }}
          />
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-600">
          <div className="flex flex-wrap gap-5">
            <span className="inline-flex items-center gap-1.5">
              <Phone className="h-3.5 w-3.5 text-slate-400" />
              {borrower.phone || 'No phone number'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Mail className="h-3.5 w-3.5 text-slate-400" />
              {borrower.email || 'No email'}
            </span>
            <span>
              <strong className="text-slate-800">Notes:</strong> {borrower.notes || 'None'}
            </span>
          </div>
        </div>
      </div>

      {/* Payment History & Notification Logs */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="text-base font-bold text-navy-900">Payment History</h3>
          <p className="mb-4 text-xs text-slate-500">All partial and full installments recorded</p>

          {payments.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">No payments recorded yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {payments.map((p) => (
                <div key={p._id} className="flex items-center justify-between py-3 text-sm">
                  <div>
                    <p className="font-semibold text-navy-900 tabular-nums">
                      {formatINR(p.paymentAmount)}
                    </p>
                    <p className="text-xs text-slate-500">
                      {formatDateDDMMYYYY(p.paymentDate)} • {p.paymentMethod} ({p.paymentId})
                    </p>
                    {p.notes && <p className="mt-0.5 text-xs text-slate-400">{p.notes}</p>}
                  </div>
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                    Received
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="flex items-center gap-2 text-base font-bold text-navy-900">
            <Bell className="h-4 w-4 text-amber-500" />
            Reminder &amp; Alert History
          </h3>
          <p className="mb-4 text-xs text-slate-500">Automated notifications generated for this loan</p>

          {notifications.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              No reminders have been triggered for this borrower yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {notifications.map((n) => {
                const meta =
                  NOTIFICATION_TYPE_META[n.notificationType] || NOTIFICATION_TYPE_META.OVERDUE;
                return (
                  <div key={n._id} className="py-3 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                      <span className="text-xs text-slate-400">
                        {formatDateDDMMYYYY(n.notificationDate)}
                      </span>
                    </div>
                    <p className="mt-1.5 text-slate-700">{n.message}</p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <BorrowerFormModal
        open={editOpen}
        initialBorrower={borrower}
        onClose={() => setEditOpen(false)}
        onSubmit={handleUpdate}
      />
      <PaymentModal
        open={paymentOpen}
        borrower={borrower}
        onClose={() => setPaymentOpen(false)}
        onSubmit={handlePayment}
      />
      <ConfirmModal
        open={deleteOpen}
        title="Delete Borrower Record"
        message={`Permanently delete ${borrower.name} and all payment/alert records?`}
        confirmLabel="Delete"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteOpen(false)}
      />
    </div>
  );
}
