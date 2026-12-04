import {
  CreditCard,
  Eye,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import BorrowerFormModal from '../components/BorrowerFormModal';
import ConfirmModal from '../components/ConfirmModal';
import PaymentModal from '../components/PaymentModal';
import QuickRemindActions from '../components/QuickRemindActions';
import StatusBadge from '../components/StatusBadge';
import { borrowersApi } from '../services/api';
import {
  formatDateDDMMYYYY,
  formatINR,
  getDueCountdownText,
} from '../utils/formatters';

const FILTER_TABS = [
  { key: 'all', label: 'All' },
  { key: 'pending', label: 'Pending' },
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'overdue', label: 'Overdue' },
  { key: 'paid', label: 'Paid' },
];

export default function BorrowersPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialStatus = searchParams.get('status') || 'all';

  const [borrowers, setBorrowers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState(initialStatus);

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingBorrower, setEditingBorrower] = useState(null);
  const [paymentBorrower, setPaymentBorrower] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadBorrowers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await borrowersApi.list({
        search: search.trim(),
        status: statusFilter,
      });
      setBorrowers(res.borrowers || []);
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadBorrowers();
    }, 200);
    return () => clearTimeout(timer);
  }, [loadBorrowers]);

  const handleStatusChange = (nextStatus) => {
    setStatusFilter(nextStatus);
    if (nextStatus === 'all') {
      searchParams.delete('status');
    } else {
      searchParams.set('status', nextStatus);
    }
    setSearchParams(searchParams);
  };

  const handleSaveBorrower = async (payload) => {
    if (editingBorrower) {
      await borrowersApi.update(editingBorrower._id, payload);
    } else {
      await borrowersApi.create(payload);
    }
    window.dispatchEvent(new Event('mlms-alerts-updated'));
    setTimeout(() => window.dispatchEvent(new Event('mlms-alerts-updated')), 1500);
    await loadBorrowers();
  };

  const handleRecordPayment = async (borrowerId, payload) => {
    await borrowersApi.addPayment(borrowerId, payload);
    window.dispatchEvent(new Event('mlms-alerts-updated'));
    setTimeout(() => window.dispatchEvent(new Event('mlms-alerts-updated')), 1500);
    await loadBorrowers();
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await borrowersApi.remove(deleteTarget._id);
      setDeleteTarget(null);
      window.dispatchEvent(new Event('mlms-alerts-updated'));
      await loadBorrowers();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-navy-900">Borrowers</h2>
          <p className="text-sm text-slate-500">
            Manage loans, due dates, partial payments, and borrower records
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditingBorrower(null);
            setFormModalOpen(true);
          }}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700"
        >
          <Plus className="h-4 w-4" />
          Add Borrower
        </button>
      </div>

      {/* Search & Status Filters */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm lg:flex-row lg:items-center">
        <div className="relative w-full lg:max-w-sm">
          <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search by borrower name, phone, or ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-4 text-sm focus:border-navy-500 focus:outline-none focus:ring-2 focus:ring-navy-500/20"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {FILTER_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => handleStatusChange(tab.key)}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                statusFilter === tab.key
                  ? 'bg-navy-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Borrowers Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-navy-900 text-xs uppercase tracking-wider text-navy-100">
              <tr>
                <th className="px-4 py-3.5 font-semibold">Person Name</th>
                <th className="px-4 py-3.5 font-semibold">Amount Given</th>
                <th className="px-4 py-3.5 font-semibold">Given Date</th>
                <th className="px-4 py-3.5 font-semibold">Duration</th>
                <th className="px-4 py-3.5 font-semibold">Due Date</th>
                <th className="px-4 py-3.5 font-semibold">Remaining</th>
                <th className="px-4 py-3.5 font-semibold">Status</th>
                <th className="px-4 py-3.5 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                    Loading borrowers...
                  </td>
                </tr>
              ) : borrowers.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                    No borrowers match your current search or filter.
                  </td>
                </tr>
              ) : (
                borrowers.map((b) => {
                  const countdown = getDueCountdownText(b.dueDate, b.status);
                  return (
                    <tr key={b._id} className="transition hover:bg-slate-50/80">
                      <td className="px-4 py-3.5">
                        <Link
                          to={`/borrowers/${b._id}`}
                          className="font-semibold text-navy-900 hover:text-emerald-700 hover:underline"
                        >
                          {b.name}
                        </Link>
                        <div className="text-xs text-slate-500">
                          {b.borrowerId} {b.phone ? `• ${b.phone}` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 tabular-nums">
                        <div className="font-semibold text-slate-900">{formatINR(b.amountGiven)}</div>
                        {b.totalPayable !== b.amountGiven && (
                          <div className="text-xs text-slate-500">
                            Payable: {formatINR(b.totalPayable)} ({b.interestRate}%)
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-xs font-medium text-slate-700">
                        {formatDateDDMMYYYY(b.givenDate)}
                      </td>
                      <td className="px-4 py-3.5 text-xs font-semibold text-navy-800">
                        {b.durationMonths} {b.durationMonths === 1 ? 'Month' : 'Months'}
                      </td>
                      <td className="px-4 py-3.5 text-xs">
                        <div className="font-semibold text-slate-800">
                          {formatDateDDMMYYYY(b.dueDate)}
                        </div>
                        {countdown && (
                          <div
                            className={`text-[11px] font-medium ${
                              b.status === 'overdue'
                                ? 'text-rose-600'
                                : b.status === 'upcoming'
                                  ? 'text-amber-600'
                                  : b.status === 'paid'
                                    ? 'text-emerald-600'
                                    : 'text-slate-400'
                            }`}
                          >
                            {countdown}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 tabular-nums">
                        <div className="font-bold text-navy-900">{formatINR(b.remainingAmount)}</div>
                        <div className="text-[11px] text-emerald-700">
                          Paid: {formatINR(b.amountPaid)}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge status={b.status} />
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <QuickRemindActions borrower={b} compact />
                          {b.remainingAmount > 0 && (
                            <button
                              type="button"
                              onClick={() => setPaymentBorrower(b)}
                              title="Record Payment"
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                            >
                              <CreditCard className="h-3.5 w-3.5" />
                              Pay
                            </button>
                          )}
                          <Link
                            to={`/borrowers/${b._id}`}
                            title="View Details"
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-navy-900"
                          >
                            <Eye className="h-4 w-4" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingBorrower(b);
                              setFormModalOpen(true);
                            }}
                            title="Edit Borrower"
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-navy-900"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(b)}
                            title="Delete Borrower"
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <BorrowerFormModal
        open={formModalOpen}
        initialBorrower={editingBorrower}
        onClose={() => {
          setFormModalOpen(false);
          setEditingBorrower(null);
        }}
        onSubmit={handleSaveBorrower}
      />

      <PaymentModal
        open={Boolean(paymentBorrower)}
        borrower={paymentBorrower}
        onClose={() => setPaymentBorrower(null)}
        onSubmit={handleRecordPayment}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Borrower Record"
        message={`Are you sure you want to delete ${deleteTarget?.name} (${deleteTarget?.borrowerId})? This will permanently remove their loan, payment history, and notification logs.`}
        confirmLabel="Delete Borrower"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
