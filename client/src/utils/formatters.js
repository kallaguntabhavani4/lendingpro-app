export function formatINR(amount) {
  const num = Number(amount || 0);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(num);
}

export function formatDateDDMMYYYY(dateInput) {
  if (!dateInput) return '-';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '-';
  const day = String(d.getUTCDate()).padStart(2, '0');
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const year = d.getUTCFullYear();
  return `${day}-${month}-${year}`;
}

export function toInputDateValue(dateInput) {
  if (!dateInput) return '';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '';
  const day = String(d.getUTCDate()).padStart(2, '0');
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const year = d.getUTCFullYear();
  return `${year}-${month}-${day}`;
}

export function getTodayInputDate() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function calculateDueDatePreview(givenDateStr, monthsInput) {
  const months = Number(monthsInput);
  if (!givenDateStr || !Number.isInteger(months) || months < 1) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(givenDateStr.trim());
  if (!match) return null;
  const startYear = Number(match[1]);
  const startMonth = Number(match[2]) - 1;
  const startDay = Number(match[3]);

  const totalMonths = startMonth + months;
  const targetYear = startYear + Math.floor(totalMonths / 12);
  const targetMonth = totalMonths % 12;
  const maxDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const targetDay = Math.min(startDay, maxDay);

  return new Date(Date.UTC(targetYear, targetMonth, targetDay));
}

export function calculateTotalPayablePreview(amountGiven, interestRate, durationMonths) {
  const principal = Number(amountGiven) || 0;
  const rate = Number(interestRate) || 0;
  const months = Number(durationMonths) || 0;
  if (principal <= 0) return { interest: 0, total: 0 };
  const interest = Math.round((principal * (rate / 100) * (months / 12) + Number.EPSILON) * 100) / 100;
  const total = Math.round((principal + interest + Number.EPSILON) * 100) / 100;
  return { interest, total };
}

export const STATUS_META = {
  paid: {
    label: 'Paid',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotClass: 'bg-emerald-500',
  },
  upcoming: {
    label: 'Upcoming',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    dotClass: 'bg-amber-500',
  },
  overdue: {
    label: 'Overdue',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    dotClass: 'bg-rose-500',
  },
  pending: {
    label: 'Pending',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
    dotClass: 'bg-blue-500',
  },
};

export const NOTIFICATION_TYPE_META = {
  '7_DAY_REMINDER': {
    label: '7 Days Before Due',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  '5_DAY_REMINDER': {
    label: '5 Days Before Due',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  '3_DAY_REMINDER': {
    label: '3 Days Before Due',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  '1_DAY_REMINDER': {
    label: '1 Day Before Due',
    badgeClass: 'bg-orange-50 text-orange-700 border-orange-200',
  },
  DUE_TODAY: {
    label: 'Due Today',
    badgeClass: 'bg-orange-100 text-orange-800 border-orange-300',
  },
  OVERDUE: {
    label: 'Not Paid / Overdue',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
  },
};

export function getDueCountdownText(dueDateInput, status) {
  if (status === 'paid') return 'Settled';
  if (!dueDateInput) return '';
  const due = new Date(dueDateInput);
  if (Number.isNaN(due.getTime())) return '';

  const now = new Date();
  const dueUtc = Date.UTC(due.getUTCFullYear(), due.getUTCMonth(), due.getUTCDate());
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round((dueUtc - todayUtc) / (24 * 60 * 60 * 1000));

  if (diffDays < 0) {
    const d = Math.abs(diffDays);
    return `Overdue by ${d} day${d === 1 ? '' : 's'}`;
  }
  if (diffDays === 0) return 'Due today';
  if (diffDays === 1) return 'Due tomorrow';
  return `Due in ${diffDays} days`;
}

export function buildReminderMessage(borrower) {
  const dueText = formatDateDDMMYYYY(borrower.dueDate);
  const amountText = formatINR(borrower.remainingAmount);
  return `Hello ${borrower.name}, friendly reminder regarding your loan (${borrower.borrowerId}). Remaining amount: ${amountText}, Due Date: ${dueText}. Please arrange repayment at your earliest convenience. Thank you.`;
}

export function buildWhatsAppReminderUrl(borrower) {
  if (!borrower?.phone) return null;
  const digits = borrower.phone.replace(/[^\d]/g, '');
  if (!digits) return null;
  const normalized = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(buildReminderMessage(borrower))}`;
}

export function buildSmsReminderUrl(borrower) {
  if (!borrower?.phone) return null;
  const cleaned = borrower.phone.replace(/[^\d+]/g, '');
  if (!cleaned) return null;
  const normalized = cleaned.startsWith('+')
    ? cleaned
    : cleaned.length === 10
      ? `+91${cleaned}`
      : `+${cleaned}`;
  return `sms:${normalized}?body=${encodeURIComponent(buildReminderMessage(borrower))}`;
}

export function buildEmailReminderUrl(borrower) {
  if (!borrower?.email) return null;
  const subject = `Repayment Reminder: ${formatINR(borrower.remainingAmount)} due on ${formatDateDDMMYYYY(borrower.dueDate)}`;
  return `mailto:${encodeURIComponent(borrower.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(buildReminderMessage(borrower))}`;
}
