import Borrower from '../models/Borrower.js';
import Notification from '../models/Notification.js';
import Payment from '../models/Payment.js';
import { computeLoanStatus, roundMoney } from '../utils/loanCalculator.js';

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export async function getDashboardData(req, res, next) {
  try {
    const ownerId = req.admin._id;
    const borrowers = await Borrower.find({ owner: ownerId }).sort({ dueDate: 1 });
    const now = new Date();

    // Keep status fresh on dashboard view
    for (const borrower of borrowers) {
      const freshStatus = computeLoanStatus({
        remainingAmount: borrower.remainingAmount,
        dueDate: borrower.dueDate,
        referenceDate: now,
      });
      if (borrower.status !== freshStatus) {
        borrower.status = freshStatus;
        await borrower.save();
      }
    }

    const [payments, unreadAlerts, unreadCount] = await Promise.all([
      Payment.find({ owner: ownerId }).populate('borrower', 'name borrowerId').sort({ paymentDate: -1 }).lean(),
      Notification.find({ owner: ownerId, status: 'unread' })
        .populate('borrower', 'name phone dueDate remainingAmount status')
        .sort({ createdAt: -1 })
        .limit(10)
        .lean(),
      Notification.countDocuments({ owner: ownerId, status: 'unread' }),
    ]);

    const stats = {
      totalBorrowers: borrowers.length,
      totalAmountLent: 0,
      totalAmountPayable: 0,
      totalAmountReceived: 0,
      totalPendingAmount: 0,
      upcomingDuesCount: 0,
      overduePaymentsCount: 0,
      paidLoansCount: 0,
      pendingLoansCount: 0,
      unreadNotificationsCount: unreadCount,
    };

    const statusCounts = { paid: 0, upcoming: 0, overdue: 0, pending: 0 };
    const upcomingBorrowers = [];
    const overdueBorrowers = [];

    for (const b of borrowers) {
      stats.totalAmountLent += b.amountGiven;
      stats.totalAmountPayable += b.totalPayable;
      stats.totalPendingAmount += b.remainingAmount;

      statusCounts[b.status] = (statusCounts[b.status] || 0) + 1;

      if (b.status === 'upcoming') {
        stats.upcomingDuesCount += 1;
        upcomingBorrowers.push(b);
      } else if (b.status === 'overdue') {
        stats.overduePaymentsCount += 1;
        overdueBorrowers.push(b);
      } else if (b.status === 'paid') {
        stats.paidLoansCount += 1;
      } else if (b.status === 'pending') {
        stats.pendingLoansCount += 1;
      }
    }

    stats.totalAmountReceived = payments.reduce((sum, p) => sum + p.paymentAmount, 0);

    stats.totalAmountLent = roundMoney(stats.totalAmountLent);
    stats.totalAmountPayable = roundMoney(stats.totalAmountPayable);
    stats.totalAmountReceived = roundMoney(stats.totalAmountReceived);
    stats.totalPendingAmount = roundMoney(stats.totalPendingAmount);

    // Build monthly lending vs collection series
    const monthMap = new Map();
    const ensureMonth = (d) => {
      const date = new Date(d);
      const y = date.getUTCFullYear();
      const m = date.getUTCMonth() + 1;
      const key = `${y}-${String(m).padStart(2, '0')}`;
      if (!monthMap.has(key)) {
        monthMap.set(key, {
          key,
          label: `${MONTH_NAMES[m - 1]} ${y}`,
          lent: 0,
          collected: 0,
        });
      }
      return monthMap.get(key);
    };

    for (const b of borrowers) {
      const entry = ensureMonth(b.givenDate);
      entry.lent = roundMoney(entry.lent + b.amountGiven);
    }
    for (const p of payments) {
      const entry = ensureMonth(p.paymentDate);
      entry.collected = roundMoney(entry.collected + p.paymentAmount);
    }

    const monthlyChart = Array.from(monthMap.values())
      .sort((a, b) => a.key.localeCompare(b.key))
      .slice(-12);

    const statusBreakdown = [
      { name: 'Paid', key: 'paid', value: statusCounts.paid, color: '#10B981' },
      { name: 'Upcoming', key: 'upcoming', value: statusCounts.upcoming, color: '#F59E0B' },
      { name: 'Overdue', key: 'overdue', value: statusCounts.overdue, color: '#EF4444' },
      { name: 'Pending', key: 'pending', value: statusCounts.pending, color: '#3B82F6' },
    ];

    res.json({
      stats,
      monthlyChart,
      statusBreakdown,
      upcomingBorrowers: upcomingBorrowers.slice(0, 8),
      overdueBorrowers: overdueBorrowers.slice(0, 8),
      recentAlerts: unreadAlerts,
      recentPayments: payments.slice(0, 6),
    });
  } catch (err) {
    next(err);
  }
}
