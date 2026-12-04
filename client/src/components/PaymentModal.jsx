import { IndianRupee, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { formatINR, getTodayInputDate } from '../utils/formatters';

export default function PaymentModal({ open, borrower, onClose, onSubmit }) {
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentDate, setPaymentDate] = useState(getTodayInputDate());
  const [paymentMethod, setPaymentMethod] = useState('UPI');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open && borrower) {
      setPaymentAmount(String(borrower.remainingAmount || ''));
      setPaymentDate(getTodayInputDate());
      setPaymentMethod('UPI');
      setNotes('');
      setError('');
    }
  }, [open, borrower]);

  if (!open || !borrower) return null;

  const parsedAmount = Number(paymentAmount) || 0;
  const remainingAfter = Math.max(0, Math.round((borrower.remainingAmount - parsedAmount) * 100) / 100);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (parsedAmount <= 0) {
      setError('Payment amount must be greater than ₹0.');
      return;
    }
    if (parsedAmount > borrower.remainingAmount) {
      setError(`Payment cannot exceed remaining balance (${formatINR(borrower.remainingAmount)}).`);
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit(borrower._id, {
        paymentAmount: parsedAmount,
        paymentDate,
        paymentMethod,
        notes: notes.trim(),
      });
      onClose();
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Failed to record payment.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-lg font-bold text-navy-900">Record Payment</h2>
            <p className="text-xs text-slate-500">
              {borrower.name} ({borrower.borrowerId})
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

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-sm text-rose-700">
              {error}
            </div>
          )}

          <div className="rounded-xl bg-navy-50 p-3.5 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-600">Current Remaining Balance</span>
              <span className="font-bold text-navy-900 tabular-nums">
                {formatINR(borrower.remainingAmount)}
              </span>
            </div>
            <div className="mt-1 flex justify-between text-xs">
              <span className="text-slate-500">Balance After Payment</span>
              <span
                className={`font-semibold tabular-nums ${
                  remainingAfter === 0 ? 'text-emerald-700' : 'text-slate-700'
                }`}
              >
                {formatINR(remainingAfter)} {remainingAfter === 0 ? '(Loan will be Marked Paid)' : ''}
              </span>
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                Payment Amount (₹)
              </label>
              <button
                type="button"
                onClick={() => setPaymentAmount(String(borrower.remainingAmount))}
                className="text-xs font-semibold text-emerald-600 hover:text-emerald-700"
              >
                Pay Full Balance
              </button>
            </div>
            <div className="relative">
              <IndianRupee className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <input
                type="number"
                required
                min="0.01"
                max={borrower.remainingAmount}
                step="0.01"
                value={paymentAmount}
                onChange={(e) => setPaymentAmount(e.target.value)}
                className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3.5 text-sm tabular-nums focus:border-navy-500 focus:outline-none focus:ring-2 focus:ring-navy-500/20"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Payment Date
              </label>
              <input
                type="date"
                required
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-navy-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Method
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm focus:border-navy-500 focus:outline-none"
              >
                <option value="UPI">UPI</option>
                <option value="Cash">Cash</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Cheque">Cheque</option>
                <option value="Other">Other</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Notes (Optional)
            </label>
            <input
              type="text"
              placeholder="Transaction ref / remarks"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-navy-500 focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {submitting ? 'Recording...' : 'Record Payment'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
