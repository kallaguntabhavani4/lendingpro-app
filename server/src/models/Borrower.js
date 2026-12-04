import mongoose from 'mongoose';

const borrowerSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Admin',
      required: true,
      index: true,
    },
    borrowerId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
      index: true,
    },
    phone: {
      type: String,
      trim: true,
      default: '',
      maxlength: 25,
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: '',
      maxlength: 150,
    },
    amountGiven: {
      type: Number,
      required: true,
      min: [1, 'Amount given must be greater than 0'],
    },
    givenDate: {
      type: Date,
      required: true,
    },
    durationMonths: {
      type: Number,
      required: true,
      min: [1, 'Duration must be at least 1 month'],
      max: [360, 'Duration cannot exceed 360 months'],
    },
    dueDate: {
      type: Date,
      required: true,
      index: true,
    },
    interestRate: {
      type: Number,
      default: 0,
      min: [0, 'Interest rate cannot be negative'],
      max: [500, 'Interest rate is unrealistically high'],
    },
    totalPayable: {
      type: Number,
      required: true,
      min: 0,
    },
    amountPaid: {
      type: Number,
      default: 0,
      min: 0,
    },
    remainingAmount: {
      type: Number,
      required: true,
      min: 0,
    },
    status: {
      type: String,
      enum: ['pending', 'upcoming', 'overdue', 'paid'],
      default: 'pending',
      index: true,
    },
    notes: {
      type: String,
      trim: true,
      default: '',
      maxlength: 1000,
    },
  },
  { timestamps: true }
);

borrowerSchema.index({ name: 'text', phone: 'text', borrowerId: 'text' });

const Borrower = mongoose.model('Borrower', borrowerSchema);
export default Borrower;
