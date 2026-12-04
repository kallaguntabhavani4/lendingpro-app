import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import StatCard from '../components/StatCard';
import StatusBadge from '../components/StatusBadge';
import { reportsApi } from '../services/api';
import { formatDateDDMMYYYY, formatINR } from '../utils/formatters';

const REPORT_TABS = [
  { key: 'monthly-lending', label: 'Monthly Lending' },
  { key: 'monthly-collection', label: 'Monthly Collection' },
  { key: 'pending', label: 'Pending Payments' },
  { key: 'overdue', label: 'Overdue Payments' },
];

export default function ReportsPage() {
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('monthly-lending');
  const [exporting, setExporting] = useState('');

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const data = await reportsApi.getOverview();
      setReport(data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const handleExport = async (format) => {
    setExporting(format);
    try {
      await reportsApi.downloadExport(format, { type: 'all' });
    } finally {
      setExporting('');
    }
  };

  if (loading || !report) {
    return <div className="py-16 text-center text-sm text-slate-500">Generating financial reports...</div>;
  }

  const { totals, monthlyLending, monthlyCollection, pendingReport, overdueReport } = report;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-navy-900">Financial Reports</h2>
          <p className="text-sm text-slate-500">
            Monthly lending, collection summaries, pending &amp; overdue exports
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => handleExport('excel')}
            disabled={Boolean(exporting)}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
          >
            <FileSpreadsheet className="h-4 w-4" />
            {exporting === 'excel' ? 'Exporting...' : 'Export Excel (.xlsx)'}
          </button>
          <button
            type="button"
            onClick={() => handleExport('pdf')}
            disabled={Boolean(exporting)}
            className="inline-flex items-center gap-2 rounded-xl bg-navy-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-navy-800 disabled:opacity-60"
          >
            <FileText className="h-4 w-4" />
            {exporting === 'pdf' ? 'Exporting...' : 'Export PDF'}
          </button>
        </div>
      </div>

      {/* Summary Totals */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Total Principal Lent" value={formatINR(totals.totalLent)} accent="navy" />
        <StatCard title="Total Expected Payable" value={formatINR(totals.totalPayable)} accent="blue" />
        <StatCard title="Total Collected" value={formatINR(totals.totalCollected)} accent="green" />
        <StatCard title="Total Pending" value={formatINR(totals.totalPending)} accent="amber" />
      </div>

      {/* Report Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex flex-wrap gap-2">
          {REPORT_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
                activeTab === tab.key
                  ? 'bg-navy-900 text-white'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => reportsApi.downloadExport('excel', { type: activeTab })}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-800"
        >
          <Download className="h-3.5 w-3.5" />
          Export Current Tab (.xlsx)
        </button>
      </div>

      {/* Tab Content */}
      {activeTab === 'monthly-lending' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="mb-4 text-base font-bold text-navy-900">Monthly Lending Chart</h3>
            <div className="h-72">
              {monthlyLending.length === 0 ? (
                <p className="py-12 text-center text-sm text-slate-400">No lending data available.</p>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monthlyLending}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip formatter={(v) => formatINR(v)} />
                    <Legend />
                    <Bar dataKey="totalLent" name="Principal Lent" fill="#163567" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="totalPayable" name="Total Payable" fill="#10B981" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-navy-900 text-xs uppercase text-navy-100">
                <tr>
                  <th className="px-4 py-3">Month</th>
                  <th className="px-4 py-3">Loans Disbursed</th>
                  <th className="px-4 py-3">Principal Lent</th>
                  <th className="px-4 py-3">Total Payable</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {monthlyLending.map((row) => (
                  <tr key={row.label}>
                    <td className="px-4 py-3 font-semibold text-navy-900">{row.label}</td>
                    <td className="px-4 py-3">{row.loanCount}</td>
                    <td className="px-4 py-3 font-medium tabular-nums">{formatINR(row.totalLent)}</td>
                    <td className="px-4 py-3 font-medium tabular-nums">{formatINR(row.totalPayable)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'monthly-collection' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="mb-4 text-base font-bold text-navy-900">Monthly Collection Chart</h3>
            <div className="h-72">
              {monthlyCollection.length === 0 ? (
                <p className="py-12 text-center text-sm text-slate-400">No collections recorded yet.</p>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monthlyCollection}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip formatter={(v) => formatINR(v)} />
                    <Bar dataKey="totalCollected" name="Collected" fill="#10B981" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-navy-900 text-xs uppercase text-navy-100">
                <tr>
                  <th className="px-4 py-3">Month</th>
                  <th className="px-4 py-3">Payments Count</th>
                  <th className="px-4 py-3">Total Collected</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {monthlyCollection.map((row) => (
                  <tr key={row.label}>
                    <td className="px-4 py-3 font-semibold text-navy-900">{row.label}</td>
                    <td className="px-4 py-3">{row.paymentCount}</td>
                    <td className="px-4 py-3 font-bold text-emerald-700 tabular-nums">
                      {formatINR(row.totalCollected)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {(activeTab === 'pending' || activeTab === 'overdue') && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-navy-900 text-xs uppercase text-navy-100">
                <tr>
                  <th className="px-4 py-3">Borrower</th>
                  <th className="px-4 py-3">Phone</th>
                  <th className="px-4 py-3">Total Payable</th>
                  <th className="px-4 py-3">Remaining</th>
                  <th className="px-4 py-3">Due Date</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(activeTab === 'pending' ? pendingReport : overdueReport).map((b) => (
                  <tr key={b._id}>
                    <td className="px-4 py-3">
                      <Link
                        to={`/borrowers/${b._id}`}
                        className="font-semibold text-navy-900 hover:underline"
                      >
                        {b.name}
                      </Link>
                      <div className="text-xs text-slate-400">{b.borrowerId}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{b.phone || '-'}</td>
                    <td className="px-4 py-3 tabular-nums">{formatINR(b.totalPayable)}</td>
                    <td className="px-4 py-3 font-bold text-navy-900 tabular-nums">
                      {formatINR(b.remainingAmount)}
                    </td>
                    <td className="px-4 py-3">{formatDateDDMMYYYY(b.dueDate)}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={b.status} />
                    </td>
                  </tr>
                ))}
                {(activeTab === 'pending' ? pendingReport : overdueReport).length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                      No records in this report.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
