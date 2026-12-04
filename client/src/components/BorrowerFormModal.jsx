import { CalendarClock, IndianRupee, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  calculateDueDatePreview,
  calculateTotalPayablePreview,
  formatDateDDMMYYYY,
  formatINR,
  getTodayInputDate,
  toInputDateValue,
} from '../utils/formatters';

export default function BorrowerFormModal({ open, initialBorrower = null, onClose, onSubmit }) {
  const isEditing = Boolean(initialBorrower);

  const [form, setForm] = useState({
    name: '',
    phone: '',
    email: '',
    amountGiven: '',
    givenDate: getTodayInputDate(),
    durationMonths: '3',
    interestRate: '0',
    notes: '',
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setError('');
      if (initialBorrower) {
        setForm({
          name: initialBorrower.name || '',
          phone: initialBorrower.phone || '',
          email: initialBorrower.email || '',
          amountGiven: String(initialBorrower.amountGiven ?? ''),
          givenDate: toInputDateValue(initialBorrower.givenDate) || getTodayInputDate(),
          durationMonths: String(initialBorrower.durationMonths ?? '1'),
          interestRate: String(initialBorrower.interestRate ?? '0'),
          notes: initialBorrower.notes || '',
        });
      } else {
        setForm({
          name: '',
          phone: '',
          email: '',
          amountGiven: '',
          givenDate: getTodayInputDate(),
          durationMonths: '3',
          interestRate: '0',
          notes: '',
        });
      }
    }
  }, [open, initialBorrower]);

  if (!open) return null;

  const dueDatePreview = calculateDueDatePreview(form.givenDate, form.durationMonths);
  const { interest, total } = calculateTotalPayablePreview(
    form.amountGiven,
    form.interestRate,
    form.durationMonths
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!form.name.trim()) {
      setError('Person name is required.');
      return;
    }
    if (!form.amountGiven || Number(form.amountGiven) <= 0) {
      setError('Amount given must be greater than ₹0.');
      return;
    }
    if (!form.givenDate) {
      setError('Given date is required.');
      return;
    }
    const months = Number(form.durationMonths);
    if (!Number.isInteger(months) || months < 1) {
      setError('Number of months must be at least 1.');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        name: form.name.trim(),
        phone: form.phone.trim(),
        email: form.email.trim(),
        amountGiven: Number(form.amountGiven),
        givenDate: form.givenDate,
        durationMonths: months,
        interestRate: form.interestRate === '' ? 0 : Number(form.interestRate),
        notes: form.notes.trim(),
      });
      onClose();
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Failed to save borrower.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/60 p-4 backdrop-blur-sm">
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-xl font-bold text-navy-900">
              {isEditing ? 'Edit Borrower Record' : 'Add New Borrower'}
            </h2>
            <p className="text-xs text-slate-500">
              Due date and total payable amount are calculated automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Person Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Ravi Kumar"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-navy-500 focus:outline-none focus:ring-2 focus:ring-navy-500/20"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Phone Number (WhatsApp / SMS)
              </label>
              <input
                type="tel"
                placeholder="+91 9876543210"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-navy-500 focus:outline-none focus:ring-2 focus:ring-navy-500/20"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Borrower Email (Optional — for direct due-date email alerts)
            </label>
            <input
              type="email"
              placeholder="borrower@example.com"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-navy-500 focus:outline-none focus:ring-2 focus:ring-navy-500/20"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Amount Given (₹) <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <IndianRupee className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <input
                  type="number"
                  required
                  min="1"
                  step="0.01"
                  placeholder="50000"
                  value={form.amountGiven}
                  onChange={(e) => setForm({ ...form, amountGiven: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3.5 text-sm tabular-nums focus:border-navy-500 focus:outline-none focus:ring-2 focus:ring-navy-500/20"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Interest Rate (% p.a., Optional)
              </label>
              <input
                type="number"
                min="0"
                max="500"
                step="0.1"
                placeholder="0"
                value={form.interestRate}
                onChange={(e) => setForm({ ...form, interestRate: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm tabular-nums focus:border-navy-500 focus:outline-none focus:ring-2 focus:ring-navy-500/20"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Given Date <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                required
                value={form.givenDate}
                onChange={(e) => setForm({ ...form, givenDate: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-navy-500 focus:outline-none focus:ring-2 focus:ring-navy-500/20"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Number of Months <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                required
                min="1"
                max="360"
                value={form.durationMonths}
                onChange={(e) => setForm({ ...form, durationMonths: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm tabular-nums focus:border-navy-500 focus:outline-none focus:ring-2 focus:ring-navy-500/20"
              />
            </div>
          </div>

          {/* Live Automatic Calculation Preview */}
          <div className="rounded-xl border border-emerald-200 bg-gradient-to-r from-navy-50 to-emerald-50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="rounded-lg bg-navy-900 p-2 text-white">
                  <CalendarClock className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-600">Auto-Calculated Due Date</p>
                  <p className="text-base font-bold text-navy-900">
                    {dueDatePreview ? formatDateDDMMYYYY(dueDatePreview) : 'Enter date & months'}
                  </p>
                </div>
              </div>

              <div className="text-right">
                <p className="text-xs font-medium text-slate-600">
                  Total Payable {interest > 0 ? `(incl. ${formatINR(interest)} interest)` : '(0% interest)'}
                </p>
                <p className="text-base font-bold text-emerald-700 tabular-nums">
                  {formatINR(total)}
                </p>
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Notes (Optional)
            </label>
            <textarea
              rows={2}
              placeholder="Purpose, collateral details, or repayment agreement..."
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-navy-500 focus:outline-none focus:ring-2 focus:ring-navy-500/20"
            />
          </div>

          <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
            >
              {submitting ? 'Saving...' : isEditing ? 'Update Borrower' : 'Save Borrower'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
