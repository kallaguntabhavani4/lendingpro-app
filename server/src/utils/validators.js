import { roundMoney, toUtcDate } from './loanCalculator.js';

export function validatePasswordStrength(password) {
  const value = typeof password === 'string' ? password : '';
  const missing = [];
  if (value.length < 8) missing.push('at least 8 characters');
  if (!/[A-Z]/.test(value)) missing.push('1 uppercase letter');
  if (!/[a-z]/.test(value)) missing.push('1 lowercase letter');
  if (!/\d/.test(value)) missing.push('1 number');
  if (!/[^A-Za-z0-9]/.test(value)) missing.push('1 special character');

  return {
    valid: missing.length === 0,
    message:
      missing.length === 0
        ? ''
        : `Password must include ${missing.join(', ')}.`,
  };
}

export function validateBorrowerPayload(body, { partial = false } = {}) {
  const errors = [];
  const data = {};

  if (!partial || body.name !== undefined) {
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name) {
      errors.push('Person name is required.');
    } else if (name.length > 120) {
      errors.push('Person name cannot exceed 120 characters.');
    } else {
      data.name = name;
    }
  }

  if (body.phone !== undefined) {
    const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
    if (phone && !/^[+\d\s()-]{7,20}$/.test(phone)) {
      errors.push('Phone number format is invalid.');
    } else {
      data.phone = phone;
    }
  }

  if (body.email !== undefined) {
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.push('Borrower email format is invalid.');
    } else {
      data.email = email;
    }
  }

  if (!partial || body.amountGiven !== undefined) {
    const amountGiven = roundMoney(body.amountGiven);
    if (!Number.isFinite(amountGiven) || amountGiven <= 0) {
      errors.push('Amount given must be a positive number.');
    } else {
      data.amountGiven = amountGiven;
    }
  }

  if (!partial || body.givenDate !== undefined) {
    try {
      if (!body.givenDate) {
        errors.push('Given date is required.');
      } else {
        data.givenDate = toUtcDate(body.givenDate);
      }
    } catch {
      errors.push('Given date is invalid.');
    }
  }

  if (!partial || body.durationMonths !== undefined) {
    const durationMonths = Number(body.durationMonths);
    if (!Number.isInteger(durationMonths) || durationMonths < 1 || durationMonths > 360) {
      errors.push('Number of months must be a whole number between 1 and 360.');
    } else {
      data.durationMonths = durationMonths;
    }
  }

  if (body.interestRate !== undefined && body.interestRate !== '') {
    const interestRate = Number(body.interestRate);
    if (!Number.isFinite(interestRate) || interestRate < 0 || interestRate > 500) {
      errors.push('Interest rate must be between 0 and 500.');
    } else {
      data.interestRate = roundMoney(interestRate);
    }
  } else if (!partial) {
    data.interestRate = 0;
  }

  if (body.notes !== undefined) {
    data.notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 1000) : '';
  }

  return { errors, data };
}

export function validatePaymentPayload(body) {
  const errors = [];
  const data = {};

  const paymentAmount = roundMoney(body.paymentAmount);
  if (!Number.isFinite(paymentAmount) || paymentAmount <= 0) {
    errors.push('Payment amount must be greater than 0.');
  } else {
    data.paymentAmount = paymentAmount;
  }

  if (!body.paymentDate) {
    data.paymentDate = toUtcDate(new Date());
  } else {
    try {
      data.paymentDate = toUtcDate(body.paymentDate);
    } catch {
      errors.push('Payment date is invalid.');
    }
  }

  const allowedMethods = ['Cash', 'UPI', 'Bank Transfer', 'Cheque', 'Other'];
  if (body.paymentMethod) {
    if (!allowedMethods.includes(body.paymentMethod)) {
      errors.push('Invalid payment method.');
    } else {
      data.paymentMethod = body.paymentMethod;
    }
  } else {
    data.paymentMethod = 'Cash';
  }

  if (body.notes !== undefined) {
    data.notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 500) : '';
  }

  return { errors, data };
}
