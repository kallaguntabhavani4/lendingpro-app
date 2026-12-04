import mongoose from 'mongoose';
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
} from '../utils/loanCalculator.js';
import { validateBorrowerPayload } from '../utils/validators.js';

async function findBorrowerByParam(idParam, ownerId) {
  if (mongoose.Types.ObjectId.isValid(idParam)) {
    const byObjectId = await Borrower.findOne({ _id: idParam, owner: ownerId });
    if (byObjectId) return byObjectId;
  }
  return Borrower.findOne({ borrowerId: idParam, owner: ownerId });
}

export async function listBorrowers(req, res, next) {
  try {
    const ownerId = req.admin._id;
    const { search = '', status = 'all', sortBy = 'dueDate', order = 'asc' } = req.query;

    const allBorrowers = await Borrower.find({ owner: ownerId });
    const now = new Date();
    for (const b of allBorrowers) {
      const freshStatus = computeLoanStatus({
        remainingAmount: b.remainingAmount,
        dueDate: b.dueDate,
        referenceDate: now,
      });
      if (b.status !== freshStatus) {
        b.status = freshStatus;
        await b.save();
      }
    }

    const query = { owner: ownerId };
    if (status && status !== 'all') {
      query.status = status;
    }

    const trimmedSearch = search.trim();
    if (trimmedSearch) {
      const regex = new RegExp(trimmedSearch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      query.$or = [{ name: regex }, { phone: regex }, { borrowerId: regex }];
    }

    const allowedSorts = ['dueDate', 'givenDate', 'amountGiven', 'remainingAmount', 'name', 'createdAt'];
    const sortField = allowedSorts.includes(sortBy) ? sortBy : 'dueDate';
    const sortOrder = order === 'desc' ? -1 : 1;

    const borrowers = await Borrower.find(query).sort({ [sortField]: sortOrder }).lean();
    res.json({ borrowers, count: borrowers.length });
  } catch (err) {
    next(err);
  }
}

export async function getBorrowerDetails(req, res, next) {
  try {
    const ownerId = req.admin._id;
    const borrower = await findBorrowerByParam(req.params.id, ownerId);
    if (!borrower) {
      return res.status(404).json({ message: 'Borrower not found.' });
    }

    const freshStatus = computeLoanStatus({
      remainingAmount: borrower.remainingAmount,
      dueDate: borrower.dueDate,
    });
    if (borrower.status !== freshStatus) {
      borrower.status = freshStatus;
      await borrower.save();
    }

    const [payments, notifications] = await Promise.all([
      Payment.find({ borrower: borrower._id, owner: ownerId }).sort({ paymentDate: -1, createdAt: -1 }).lean(),
      Notification.find({ borrower: borrower._id, owner: ownerId }).sort({ createdAt: -1 }).lean(),
    ]);

    res.json({ borrower, payments, notifications });
  } catch (err) {
    next(err);
  }
}

export async function createBorrower(req, res, next) {
  try {
    const ownerId = req.admin._id;
    const { errors, data } = validateBorrowerPayload(req.body);
    if (errors.length > 0) {
      return res.status(400).json({ message: errors.join(' '), errors });
    }

    const dueDate = calculateDueDate(data.givenDate, data.durationMonths);
    const { totalPayable } = calculateLoanTotals(
      data.amountGiven,
      data.interestRate,
      data.durationMonths
    );

    const status = computeLoanStatus({
      remainingAmount: totalPayable,
      dueDate,
    });

    const borrower = await Borrower.create({
      owner: ownerId,
      borrowerId: generateShortId('BRW'),
      name: data.name,
      phone: data.phone || '',
      email: data.email || '',
      amountGiven: data.amountGiven,
      givenDate: data.givenDate,
      durationMonths: data.durationMonths,
      dueDate,
      interestRate: data.interestRate || 0,
      totalPayable,
      amountPaid: 0,
      remainingAmount: totalPayable,
      status,
      notes: data.notes || '',
    });

    // Run alert & external email/SMS/WhatsApp dispatch asynchronously so saving is instant
    setImmediate(() => {
      runDueDateChecks(new Date(), ownerId).catch((err) => {
        console.error('[Borrower Create Alert Error]', err.message);
      });
    });

    res.status(201).json({ borrower });
  } catch (err) {
    next(err);
  }
}

export async function updateBorrower(req, res, next) {
  try {
    const ownerId = req.admin._id;
    const borrower = await findBorrowerByParam(req.params.id, ownerId);
    if (!borrower) {
      return res.status(404).json({ message: 'Borrower not found.' });
    }

    const { errors, data } = validateBorrowerPayload(req.body, { partial: true });
    if (errors.length > 0) {
      return res.status(400).json({ message: errors.join(' '), errors });
    }

    const amountGiven = data.amountGiven ?? borrower.amountGiven;
    const givenDate = data.givenDate ?? borrower.givenDate;
    const durationMonths = data.durationMonths ?? borrower.durationMonths;
    const interestRate = data.interestRate ?? borrower.interestRate;

    const dueDate = calculateDueDate(givenDate, durationMonths);
    const { totalPayable } = calculateLoanTotals(amountGiven, interestRate, durationMonths);

    const newRemaining = roundMoney(totalPayable - borrower.amountPaid);
    if (newRemaining < 0) {
      return res.status(400).json({
        message: `Total payable (₹${totalPayable}) cannot be less than already paid amount (₹${borrower.amountPaid}).`,
      });
    }

    if (data.name !== undefined) borrower.name = data.name;
    if (data.phone !== undefined) borrower.phone = data.phone;
    if (data.email !== undefined) borrower.email = data.email;
    if (data.notes !== undefined) borrower.notes = data.notes;

    borrower.amountGiven = amountGiven;
    borrower.givenDate = givenDate;
    borrower.durationMonths = durationMonths;
    borrower.interestRate = interestRate;
    borrower.dueDate = dueDate;
    borrower.totalPayable = totalPayable;
    borrower.remainingAmount = newRemaining;
    borrower.status = computeLoanStatus({
      remainingAmount: newRemaining,
      dueDate,
    });

    await borrower.save();

    setImmediate(() => {
      runDueDateChecks(new Date(), ownerId).catch((err) => {
        console.error('[Borrower Update Alert Error]', err.message);
      });
    });

    res.json({ borrower });
  } catch (err) {
    next(err);
  }
}

export async function deleteBorrower(req, res, next) {
  try {
    const ownerId = req.admin._id;
    const borrower = await findBorrowerByParam(req.params.id, ownerId);
    if (!borrower) {
      return res.status(404).json({ message: 'Borrower not found.' });
    }

    await Promise.all([
      Payment.deleteMany({ borrower: borrower._id, owner: ownerId }),
      Notification.deleteMany({ borrower: borrower._id, owner: ownerId }),
      Borrower.deleteOne({ _id: borrower._id, owner: ownerId }),
    ]);

    res.json({ message: 'Borrower and associated records deleted successfully.' });
  } catch (err) {
    next(err);
  }
}
