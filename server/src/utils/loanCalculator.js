const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Round monetary values accurately to 2 decimal places.
 */
export function roundMoney(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

/**
 * Parse a date string (YYYY-MM-DD, DD-MM-YYYY, or ISO) or Date into UTC midnight.
 */
export function toUtcDate(input) {
  if (input instanceof Date) {
    if (Number.isNaN(input.getTime())) {
      throw new Error('Invalid date provided');
    }
    return new Date(Date.UTC(input.getUTCFullYear(), input.getUTCMonth(), input.getUTCDate()));
  }

  if (typeof input === 'string') {
    const trimmed = input.trim();
    // Support DD-MM-YYYY (e.g. 01-12-2026)
    const dmyMatch = /^(\d{2})-(\d{2})-(\d{4})$/.exec(trimmed);
    if (dmyMatch) {
      const day = Number(dmyMatch[1]);
      const month = Number(dmyMatch[2]);
      const year = Number(dmyMatch[3]);
      const d = new Date(Date.UTC(year, month - 1, day));
      if (d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day) {
        return d;
      }
      throw new Error(`Invalid calendar date: ${trimmed}`);
    }

    // Support YYYY-MM-DD
    const ymdMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
    if (ymdMatch) {
      const year = Number(ymdMatch[1]);
      const month = Number(ymdMatch[2]);
      const day = Number(ymdMatch[3]);
      const d = new Date(Date.UTC(year, month - 1, day));
      if (d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day) {
        return d;
      }
      throw new Error(`Invalid calendar date: ${trimmed}`);
    }

    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      return new Date(Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate()));
    }
  }

  throw new Error('Invalid date format');
}

/**
 * Return YYYY-MM-DD string in UTC for deterministic date keys.
 */
export function formatIsoDate(date) {
  const d = toUtcDate(date);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Format a date as DD-MM-YYYY for Indian locale readability.
 */
export function formatDisplayDate(date) {
  const d = toUtcDate(date);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${day}-${m}-${y}`;
}

/**
 * Calculate repayment due date by adding exact calendar months to givenDate.
 * Clamps to the last valid day of the target month when needed (e.g., Jan 31 + 1m -> Feb 28/29).
 * Example: 01-12-2026 + 3 months -> 01-03-2027.
 */
export function calculateDueDate(givenDate, durationMonths) {
  const start = toUtcDate(givenDate);
  const months = Number(durationMonths);
  if (!Number.isInteger(months) || months < 1) {
    throw new Error('Duration in months must be a positive integer');
  }

  const startYear = start.getUTCFullYear();
  const startMonth = start.getUTCMonth();
  const startDay = start.getUTCDate();

  const totalMonths = startMonth + months;
  const targetYear = startYear + Math.floor(totalMonths / 12);
  const targetMonth = totalMonths % 12;

  const daysInTargetMonth = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const targetDay = Math.min(startDay, daysInTargetMonth);

  return new Date(Date.UTC(targetYear, targetMonth, targetDay));
}

/**
 * Calculate total payable amount using optional annual simple interest rate (% p.a.).
 */
export function calculateLoanTotals(amountGiven, interestRate = 0, durationMonths = 1) {
  const principal = roundMoney(amountGiven);
  const rate = roundMoney(interestRate || 0);
  const months = Number(durationMonths);

  if (principal <= 0) {
    throw new Error('Amount given must be greater than 0');
  }
  if (rate < 0) {
    throw new Error('Interest rate cannot be negative');
  }

  const interestAmount = roundMoney(principal * (rate / 100) * (months / 12));
  const totalPayable = roundMoney(principal + interestAmount);

  return {
    principal,
    interestRate: rate,
    interestAmount,
    totalPayable,
  };
}

/**
 * Difference in whole calendar days: targetDate - referenceDate.
 * Positive => days remaining until due.
 * 0 => due today.
 * Negative => days overdue.
 */
export function getDaysUntilDue(dueDate, referenceDate = new Date()) {
  const dueUtc = toUtcDate(dueDate).getTime();
  const refUtc = toUtcDate(referenceDate).getTime();
  return Math.round((dueUtc - refUtc) / MS_PER_DAY);
}

/**
 * Determine borrower loan status:
 * - paid: remainingAmount <= 0
 * - overdue: remainingAmount > 0 and daysUntilDue < 0
 * - upcoming: remainingAmount > 0 and 0 <= daysUntilDue <= 7
 * - pending: remainingAmount > 0 and daysUntilDue > 7
 */
export function computeLoanStatus({ remainingAmount, dueDate, referenceDate = new Date() }) {
  const remaining = roundMoney(remainingAmount);
  if (remaining <= 0) {
    return 'paid';
  }
  const daysUntilDue = getDaysUntilDue(dueDate, referenceDate);
  if (daysUntilDue < 0) {
    return 'overdue';
  }
  if (daysUntilDue <= 7) {
    return 'upcoming';
  }
  return 'pending';
}

/**
 * Format currency in Indian Rupees (₹).
 */
export function formatINR(amount) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(roundMoney(amount));
}
