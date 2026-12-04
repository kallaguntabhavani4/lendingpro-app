import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import app from '../src/app.js';
import { bootstrapDefaultAdmin } from '../src/controllers/authController.js';
import Notification from '../src/models/Notification.js';
import { runDueDateChecks } from '../src/services/notificationService.js';
import {
  calculateDueDate,
  calculateLoanTotals,
  computeLoanStatus,
  formatDisplayDate,
} from '../src/utils/loanCalculator.js';

let mongod;
let token;
let raviId;

before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await bootstrapDefaultAdmin();
});

after(async () => {
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});

describe('Loan Calculator Business Logic', () => {
  it('calculates exact due date: 01-12-2026 + 3 months -> 01-03-2027', () => {
    const due = calculateDueDate('2026-12-01', 3);
    assert.equal(formatDisplayDate(due), '01-03-2027');

    const dueFromDmy = calculateDueDate('01-12-2026', 3);
    assert.equal(formatDisplayDate(dueFromDmy), '01-03-2027');
  });

  it('clamps month-end dates properly (Jan 31 + 1 month -> Feb 28)', () => {
    const due = calculateDueDate('2026-01-31', 1);
    assert.equal(formatDisplayDate(due), '28-02-2026');
  });

  it('computes total payable with optional simple annual interest', () => {
    const zeroInterest = calculateLoanTotals(50000, 0, 3);
    assert.equal(zeroInterest.totalPayable, 50000);

    const withInterest = calculateLoanTotals(100000, 12, 6);
    assert.equal(withInterest.interestAmount, 6000);
    assert.equal(withInterest.totalPayable, 106000);
  });

  it('computes loan statuses accurately', () => {
    assert.equal(
      computeLoanStatus({ remainingAmount: 0, dueDate: '2026-12-01', referenceDate: '2026-12-10' }),
      'paid'
    );
    assert.equal(
      computeLoanStatus({ remainingAmount: 5000, dueDate: '2026-12-05', referenceDate: '2026-12-10' }),
      'overdue'
    );
    assert.equal(
      computeLoanStatus({ remainingAmount: 5000, dueDate: '2026-12-15', referenceDate: '2026-12-10' }),
      'upcoming'
    );
    assert.equal(
      computeLoanStatus({ remainingAmount: 5000, dueDate: '2027-01-10', referenceDate: '2026-12-10' }),
      'pending'
    );
  });
});

describe('Authentication & Protected Routes', () => {
  it('blocks unauthenticated access to dashboard and borrowers', async () => {
    const res1 = await request(app).get('/api/dashboard');
    assert.equal(res1.status, 401);

    const res2 = await request(app).get('/api/borrowers');
    assert.equal(res2.status, 401);
  });

  it('logs in the admin user and returns JWT token', async () => {
    const wrongPwRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@lendingpro.in', password: 'WrongPassword@1' });
    assert.equal(wrongPwRes.status, 401);
    assert.match(wrongPwRes.body.message, /Wrong password/i);

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@lendingpro.in', password: 'Admin@123456' });

    assert.equal(res.status, 200);
    assert.ok(res.body.token);
    assert.equal(res.body.admin.email, 'admin@lendingpro.in');
    token = res.body.token;
  });
});

describe('Borrowers, Partial/Full Payments, Alerts & Reports', () => {
  it('creates Ravi borrower and auto-calculates due date 01-03-2027', async () => {
    const res = await request(app)
      .post('/api/borrowers')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Ravi',
        phone: '+91 9876543210',
        email: 'ravi@example.com',
        amountGiven: 50000,
        givenDate: '2026-12-01',
        durationMonths: 3,
        interestRate: 0,
        notes: 'Test loan for Ravi',
      });

    assert.equal(res.status, 201);
    assert.equal(res.body.borrower.name, 'Ravi');
    assert.equal(res.body.borrower.email, 'ravi@example.com');
    assert.equal(res.body.borrower.remainingAmount, 50000);
    assert.equal(formatDisplayDate(res.body.borrower.dueDate), '01-03-2027');
    assert.equal(res.body.borrower.status, 'pending');
    raviId = res.body.borrower._id;
  });

  it('searches and filters borrowers', async () => {
    const searchRes = await request(app)
      .get('/api/borrowers?search=Ravi&status=pending')
      .set('Authorization', `Bearer ${token}`);

    assert.equal(searchRes.status, 200);
    assert.equal(searchRes.body.borrowers.length, 1);
  });

  it('records partial payment without marking paid, then rejects overpayment', async () => {
    const partialRes = await request(app)
      .post(`/api/borrowers/${raviId}/payments`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        paymentAmount: 20000,
        paymentDate: '2026-12-15',
        paymentMethod: 'UPI',
      });

    assert.equal(partialRes.status, 201);
    assert.equal(partialRes.body.borrower.remainingAmount, 30000);
    assert.notEqual(partialRes.body.borrower.status, 'paid');

    const overRes = await request(app)
      .post(`/api/borrowers/${raviId}/payments`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        paymentAmount: 40000,
        paymentDate: '2026-12-16',
        paymentMethod: 'Cash',
      });
    assert.equal(overRes.status, 400);
  });

  it('generates 7-day, 5-day, 3-day, 1-day, due-today, and unpaid/overdue alerts without duplicates', async () => {
    // 7 days before 2027-03-01 is 2027-02-22
    const check7 = await runDueDateChecks('2027-02-22');
    assert.equal(check7.createdCount, 1);
    assert.equal(check7.notifications[0].notificationType, '7_DAY_REMINDER');

    // Re-running on same day must NOT create duplicate
    const check7Repeat = await runDueDateChecks('2027-02-22');
    assert.equal(check7Repeat.createdCount, 0);

    // 5 days before 2027-03-01 is 2027-02-24
    const check5 = await runDueDateChecks('2027-02-24');
    assert.equal(check5.createdCount, 1);
    assert.equal(check5.notifications[0].notificationType, '5_DAY_REMINDER');

    // 3 days before 2027-03-01 is 2027-02-26
    const check3 = await runDueDateChecks('2027-02-26');
    assert.equal(check3.createdCount, 1);
    assert.equal(check3.notifications[0].notificationType, '3_DAY_REMINDER');

    // 1 day before 2027-03-01 is 2027-02-28
    const check1 = await runDueDateChecks('2027-02-28');
    assert.equal(check1.createdCount, 1);
    assert.equal(check1.notifications[0].notificationType, '1_DAY_REMINDER');

    // Due today: 2027-03-01
    const checkDue = await runDueDateChecks('2027-03-01');
    assert.equal(checkDue.createdCount, 1);
    assert.equal(checkDue.notifications[0].notificationType, 'DUE_TODAY');

    // Overdue (Not Paid): 2027-03-03
    const checkOverdue = await runDueDateChecks('2027-03-03');
    assert.equal(checkOverdue.createdCount, 1);
    assert.equal(checkOverdue.notifications[0].notificationType, 'OVERDUE');
    assert.match(checkOverdue.notifications[0].message, /has NOT paid/i);

    const checkOverdueRepeat = await runDueDateChecks('2027-03-03');
    assert.equal(checkOverdueRepeat.createdCount, 0);

    const allNotifs = await Notification.find({ borrower: raviId });
    assert.equal(allNotifs.length, 6);
  });

  it('marks loan as paid only when remaining balance reaches zero', async () => {
    const finalRes = await request(app)
      .post(`/api/borrowers/${raviId}/payments`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        paymentAmount: 30000,
        paymentDate: '2027-03-04',
        paymentMethod: 'Bank Transfer',
      });

    assert.equal(finalRes.status, 201);
    assert.equal(finalRes.body.borrower.remainingAmount, 0);
    assert.equal(finalRes.body.borrower.status, 'paid');
  });

  it('returns dashboard stats and exports Excel and PDF reports', async () => {
    const dashRes = await request(app)
      .get('/api/dashboard')
      .set('Authorization', `Bearer ${token}`);
    assert.equal(dashRes.status, 200);
    assert.equal(dashRes.body.stats.totalBorrowers, 1);
    assert.equal(dashRes.body.stats.totalAmountLent, 50000);
    assert.equal(dashRes.body.stats.totalAmountReceived, 50000);
    assert.equal(dashRes.body.stats.totalPendingAmount, 0);

    const excelRes = await request(app)
      .get('/api/reports/export/excel?type=all')
      .set('Authorization', `Bearer ${token}`);
    assert.equal(excelRes.status, 200);
    assert.match(excelRes.headers['content-type'], /spreadsheetml/);

    const pdfRes = await request(app)
      .get('/api/reports/export/pdf?type=all')
      .set('Authorization', `Bearer ${token}`);
    assert.equal(pdfRes.status, 200);
    assert.match(pdfRes.headers['content-type'], /pdf/);
  });

  it('updates and deletes borrower cleanly', async () => {
    const updateRes = await request(app)
      .put(`/api/borrowers/${raviId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ notes: 'Updated note after settlement' });
    assert.equal(updateRes.status, 200);
    assert.equal(updateRes.body.borrower.notes, 'Updated note after settlement');

    const delRes = await request(app)
      .delete(`/api/borrowers/${raviId}`)
      .set('Authorization', `Bearer ${token}`);
    assert.equal(delRes.status, 200);
  });

  it('supports public user registration and isolates data per user', async () => {
    const weakRes = await request(app).post('/api/auth/register').send({
      name: 'Weak User',
      email: 'weak@example.com',
      password: 'Password123',
    });
    assert.equal(weakRes.status, 400);
    assert.match(weakRes.body.message, /special character/i);

    const regA = await request(app).post('/api/auth/register').send({
      name: 'User A',
      email: 'usera@example.com',
      password: 'Password@123',
    });
    assert.equal(regA.status, 201);
    assert.ok(regA.body.token);

    const regB = await request(app).post('/api/auth/register').send({
      name: 'User B',
      email: 'userb@example.com',
      password: 'Password@123',
    });
    assert.equal(regB.status, 201);

    // User A creates a borrower
    const createA = await request(app)
      .post('/api/borrowers')
      .set('Authorization', `Bearer ${regA.body.token}`)
      .send({
        name: 'User A Private Borrower',
        amountGiven: 10000,
        givenDate: '2026-12-01',
        durationMonths: 2,
      });
    assert.equal(createA.status, 201);

    // User B must NOT see User A's borrower
    const listB = await request(app)
      .get('/api/borrowers')
      .set('Authorization', `Bearer ${regB.body.token}`);
    assert.equal(listB.status, 200);
    assert.equal(listB.body.borrowers.length, 0);

    // User B cannot access User A's borrower by ID
    const detailB = await request(app)
      .get(`/api/borrowers/${createA.body.borrower._id}`)
      .set('Authorization', `Bearer ${regB.body.token}`);
    assert.equal(detailB.status, 404);
  });

  it('saves per-user auto-alert settings without exposing secrets', async () => {
    const saveRes = await request(app)
      .put('/api/auth/alert-settings')
      .set('Authorization', `Bearer ${token}`)
      .send({
        autoSendToBorrowers: true,
        smtpHost: 'smtp.gmail.com',
        smtpPort: 587,
        smtpUser: 'lender@gmail.com',
        smtpPass: 'supersecretapppass',
      });

    assert.equal(saveRes.status, 200);
    assert.equal(saveRes.body.settings.smtpUser, 'lender@gmail.com');
    assert.equal(saveRes.body.settings.hasSmtpPass, true);
    assert.equal(saveRes.body.settings.smtpPass, undefined);

    const getRes = await request(app)
      .get('/api/auth/alert-settings')
      .set('Authorization', `Bearer ${token}`);
    assert.equal(getRes.status, 200);
    assert.equal(getRes.body.settings.hasSmtpPass, true);
    assert.equal(getRes.body.settings.smtpPass, undefined);
  });

  it('supports forgot-password and reset-password with strong password rules', async () => {
    const forgotRes = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'usera@example.com' });
    assert.equal(forgotRes.status, 200);

    // Simulate setting a known reset code hash for deterministic test verification
    const crypto = await import('node:crypto');
    const Admin = (await import('../src/models/Admin.js')).default;
    const code = '654321';
    await Admin.updateOne(
      { email: 'usera@example.com' },
      {
        resetCodeHash: crypto.createHash('sha256').update(code).digest('hex'),
        resetCodeExpiresAt: new Date(Date.now() + 10 * 60 * 1000),
        resetAttempts: 0,
      }
    );

    // Reject wrong code
    const wrongCodeRes = await request(app).post('/api/auth/reset-password').send({
      email: 'usera@example.com',
      code: '000000',
      newPassword: 'NewPassword@123',
    });
    assert.equal(wrongCodeRes.status, 400);

    // Reject weak password even with right code
    const weakPwRes = await request(app).post('/api/auth/reset-password').send({
      email: 'usera@example.com',
      code,
      newPassword: 'weakpassword',
    });
    assert.equal(weakPwRes.status, 400);

    // Succeed with valid code + strong password
    const resetRes = await request(app).post('/api/auth/reset-password').send({
      email: 'usera@example.com',
      code,
      newPassword: 'NewPassword@123',
    });
    assert.equal(resetRes.status, 200);

    // Login with new password works
    const loginNewRes = await request(app).post('/api/auth/login').send({
      email: 'usera@example.com',
      password: 'NewPassword@123',
    });
    assert.equal(loginNewRes.status, 200);
    assert.ok(loginNewRes.body.token);
  });
});
