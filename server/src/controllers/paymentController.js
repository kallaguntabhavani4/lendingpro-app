import mongoose from 'mongoose';
import Borrower from '../models/Borrower.js';
import Payment from '../models/Payment.js';
import { generateShortId } from '../utils/idGenerator.js';
import { computeLoanStatus, roundMoney } from '../utils/loanCalculator.js';
import { validatePaymentPayload } from '../utils/validators.js';

async function resolveBorrower(idOrCode, ownerId) {
  if (mongoose.Types.ObjectId.isValid(idOrCode)) {
    const byId = await Borrower.findOne({ _id: idOrCode, owner: ownerId });
    if (byId) return byId;
  }
  return Borrower.findOne({ borrowerId: idOrCode, owner: ownerId });
}

export async function listPayments(req, res, next) {
  try {
    const filter = { owner: req.admin._id };
    if (req.query.borrowerId) {
      filter.borrowerId = req.query.borrowerId;
    }
    const payments = await Payment.find(filter)
      .populate('borrower', 'name borrowerId phone status')
      .sort({ paymentDate: -1, createdAt: -1 })
      .lean();

    res.json({ payments, count: payments.length });
  } catch (err) {
    next(err);
  }
}

export async function recordPayment(req, res, next) {
  try {
    const ownerId = req.admin._id;
    const targetBorrowerParam = req.params.id || req.body.borrowerId;
    if (!targetBorrowerParam) {
      return res.status(400).json({ message: 'Borrower identifier is required.' });
    }

    const borrower = await resolveBorrower(targetBorrowerParam, ownerId);
    if (!borrower) {
      return res.status(404).json({ message: 'Borrower not found.' });
    }

    if (borrower.remainingAmount <= 0) {
      return res.status(400).json({ message: 'This loan is already fully paid.' });
    }

    const { errors, data } = validatePaymentPayload(req.body);
    if (errors.length > 0) {
      return res.status(400).json({ message: errors.join(' '), errors });
    }

    if (data.paymentAmount > borrower.remainingAmount) {
      return res.status(400).json({
        message: `Payment amount (₹${data.paymentAmount}) exceeds remaining balance (₹${borrower.remainingAmount}).`,
      });
    }

    const payment = await Payment.create({
      owner: ownerId,
      paymentId: generateShortId('PAY'),
      borrowerId: borrower.borrowerId,
      borrower: borrower._id,
      paymentAmount: data.paymentAmount,
      paymentDate: data.paymentDate,
      paymentMethod: data.paymentMethod,
      notes: data.notes || '',
    });

    const newAmountPaid = roundMoney(borrower.amountPaid + data.paymentAmount);
    const rawRemaining = roundMoney(borrower.totalPayable - newAmountPaid);
    const newRemaining = rawRemaining <= 0.009 ? 0 : rawRemaining;

    borrower.amountPaid = newRemaining === 0 ? borrower.totalPayable : newAmountPaid;
    borrower.remainingAmount = newRemaining;
    borrower.status = computeLoanStatus({
      remainingAmount: newRemaining,
      dueDate: borrower.dueDate,
    });

    await borrower.save();

    res.status(201).json({
      payment,
      borrower,
      message:
        newRemaining === 0
          ? 'Full payment recorded. Loan marked as Paid.'
          : 'Partial payment recorded successfully.',
    });
  } catch (err) {
    next(err);
  }
}
