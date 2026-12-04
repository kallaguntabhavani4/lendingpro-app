import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { bootstrapDefaultAdmin } from '../controllers/authController.js';
import Borrower from '../models/Borrower.js';
import Notification from '../models/Notification.js';
import Payment from '../models/Payment.js';
import { runDueDateChecks } from '../services/notificationService.js';
import { generateShortId } from '../utils/idGenerator.js';
import {
  calculateDueDate,
  calculateLoanTotals,
  computeLoanStatus,
  roundMoney,
  toUtcDate,
} from '../utils/loanCalculator.js';

function shiftUtcDays(baseDate, offsetDays) {
  const d = toUtcDate(baseDate);
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return d;
}

function shiftUtcMonths(baseDate, offsetMonths) {
  const d = toUtcDate(baseDate);
  const year = d.getUTCFullYear();
  const month = d.getUTCMonth() + offsetMonths;
  const day = d.getUTCDate();
  const targetYear = year + Math.floor(month / 12);
  const targetMonth = ((month % 12) + 12) % 12;
  const maxDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  return new Date(Date.UTC(targetYear, targetMonth, Math.min(day, maxDay)));
}

export async function seedSampleData({ reset = false, ownerId = null } = {}) {
  const existing = await Borrower.countDocuments();
  if (existing > 0 && !reset) {
    return { seeded: false, count: existing };
  }

  let resolvedOwnerId = ownerId;
  if (!resolvedOwnerId) {
    const admin = await bootstrapDefaultAdmin();
    resolvedOwnerId = admin?._id;
  }
  if (!resolvedOwnerId) {
    throw new Error('Cannot seed sample data without an owner user');
  }

  if (existing > 0 && reset) {
    console.log('[Seed] Database already contains borrower records. Clearing for clean seed...');
    await Promise.all([
      Borrower.deleteMany({}),
      Payment.deleteMany({}),
      Notification.deleteMany({}),
    ]);
  }

  const today = toUtcDate(new Date());

  const samples = [
    {
      name: 'Ravi Kumar',
      phone: '+91 9876543210',
      amountGiven: 50000,
      givenDate: toUtcDate('2026-12-01'),
      durationMonths: 3,
      interestRate: 0,
      notes: 'Business inventory short-term advance',
      payments: [{ amount: 15000, date: toUtcDate('2026-12-03'), method: 'UPI', notes: 'Initial partial installment' }],
    },
    {
      name: 'Priya Sharma',
      phone: '+91 9811223344',
      amountGiven: 120000,
      givenDate: shiftUtcMonths(shiftUtcDays(today, 3), -2),
      durationMonths: 2,
      interestRate: 12,
      notes: 'Due in 3 days — medical clinic equipment',
      payments: [{ amount: 40000, date: shiftUtcDays(today, -15), method: 'Bank Transfer', notes: 'Part payment' }],
    },
    {
      name: 'Arjun Patel',
      phone: '+91 9900112233',
      amountGiven: 75000,
      givenDate: shiftUtcMonths(shiftUtcDays(today, 7), -1),
      durationMonths: 1,
      interestRate: 10,
      notes: 'Due in 7 days — seasonal working capital',
      payments: [],
    },
    {
      name: 'Meena Devi',
      phone: '+91 9765432109',
      amountGiven: 30000,
      givenDate: shiftUtcMonths(shiftUtcDays(today, -5), -2),
      durationMonths: 2,
      interestRate: 0,
      notes: 'Overdue by 5 days — follow up requested',
      payments: [{ amount: 10000, date: shiftUtcDays(today, -20), method: 'Cash', notes: 'First installment' }],
    },
    {
      name: 'Vikram Singh',
      phone: '+91 9123456780',
      amountGiven: 85000,
      givenDate: shiftUtcMonths(today, -4),
      durationMonths: 3,
      interestRate: 12,
      notes: 'Settled in full ahead of schedule',
      payments: [{ amount: 'FULL', date: shiftUtcDays(today, -10), method: 'Bank Transfer', notes: 'Full settlement' }],
    },
    {
      name: 'Ananya Nair',
      phone: '+91 9445566778',
      amountGiven: 45000,
      givenDate: shiftUtcMonths(today, -1),
      durationMonths: 4,
      interestRate: 8,
      notes: 'Home renovation support',
      payments: [],
    },
  ];

  for (const item of samples) {
    const dueDate = calculateDueDate(item.givenDate, item.durationMonths);
    const { totalPayable } = calculateLoanTotals(item.amountGiven, item.interestRate, item.durationMonths);

    const borrower = await Borrower.create({
      owner: resolvedOwnerId,
      borrowerId: generateShortId('BRW'),
      name: item.name,
      phone: item.phone,
      amountGiven: item.amountGiven,
      givenDate: item.givenDate,
      durationMonths: item.durationMonths,
      dueDate,
      interestRate: item.interestRate,
      totalPayable,
      amountPaid: 0,
      remainingAmount: totalPayable,
      status: computeLoanStatus({ remainingAmount: totalPayable, dueDate, referenceDate: today }),
      notes: item.notes,
    });

    for (const p of item.payments) {
      const payAmt = p.amount === 'FULL' ? borrower.remainingAmount : roundMoney(p.amount);
      await Payment.create({
        owner: resolvedOwnerId,
        paymentId: generateShortId('PAY'),
        borrowerId: borrower.borrowerId,
        borrower: borrower._id,
        paymentAmount: payAmt,
        paymentDate: p.date,
        paymentMethod: p.method,
        notes: p.notes,
      });

      borrower.amountPaid = roundMoney(borrower.amountPaid + payAmt);
      borrower.remainingAmount = roundMoney(borrower.totalPayable - borrower.amountPaid);
      if (borrower.remainingAmount <= 0.009) {
        borrower.remainingAmount = 0;
        borrower.amountPaid = borrower.totalPayable;
      }
      borrower.status = computeLoanStatus({
        remainingAmount: borrower.remainingAmount,
        dueDate: borrower.dueDate,
        referenceDate: today,
      });
      await borrower.save();
    }
  }

  const checkResult = await runDueDateChecks(today);
  console.log(`[Seed] Seeded ${samples.length} borrowers and generated ${checkResult.createdCount} alerts.`);
  return { seeded: true, count: samples.length };
}

const isCliRun = process.argv[1] && process.argv[1].endsWith('seedData.js');
if (isCliRun) {
  (async () => {
    await connectDatabase();
    await bootstrapDefaultAdmin();
    await seedSampleData({ reset: true });
    await disconnectDatabase();
  })().catch((err) => {
    console.error('[Seed] Failed:', err);
    process.exit(1);
  });
}
