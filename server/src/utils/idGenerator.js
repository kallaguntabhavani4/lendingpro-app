import crypto from 'crypto';

export function generateShortId(prefix) {
  const timestampPart = Date.now().toString(36).toUpperCase().slice(-5);
  const randomPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `${prefix}-${timestampPart}${randomPart}`;
}
