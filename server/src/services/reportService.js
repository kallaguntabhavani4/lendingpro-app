import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import Borrower from '../models/Borrower.js';
import Payment from '../models/Payment.js';
import { formatDisplayDate, formatINR, roundMoney } from '../utils/loanCalculator.js';

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatMonthLabel(year, month) {
  return `${MONTH_NAMES[month - 1]} ${year}`;
}

export async function getReportsOverview({ year, ownerId } = {}) {
  const filterMatch = {};
  const paymentMatch = {};

  if (ownerId) {
    filterMatch.owner = ownerId;
    paymentMatch.owner = ownerId;
  }

  if (year) {
    filterMatch.givenDate = {
      $gte: new Date(Date.UTC(Number(year), 0, 1)),
      $lte: new Date(Date.UTC(Number(year), 11, 31, 23, 59, 59)),
    };
    paymentMatch.paymentDate = {
      $gte: new Date(Date.UTC(Number(year), 0, 1)),
      $lte: new Date(Date.UTC(Number(year), 11, 31, 23, 59, 59)),
    };
  }

  const [borrowers, payments, monthlyLendingAgg, monthlyCollectionAgg] = await Promise.all([
    Borrower.find(filterMatch).sort({ dueDate: 1 }).lean(),
    Payment.find(paymentMatch).populate('borrower', 'name borrowerId phone').sort({ paymentDate: -1 }).lean(),
    Borrower.aggregate([
      { $match: filterMatch },
      {
        $group: {
          _id: {
            year: { $year: '$givenDate' },
            month: { $month: '$givenDate' },
          },
          totalLent: { $sum: '$amountGiven' },
          totalPayable: { $sum: '$totalPayable' },
          loanCount: { $sum: 1 },
        },
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } },
    ]),
    Payment.aggregate([
      { $match: paymentMatch },
      {
        $group: {
          _id: {
            year: { $year: '$paymentDate' },
            month: { $month: '$paymentDate' },
          },
          totalCollected: { $sum: '$paymentAmount' },
          paymentCount: { $sum: 1 },
        },
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } },
    ]),
  ]);

  const monthlyLending = monthlyLendingAgg.map((item) => ({
    year: item._id.year,
    month: item._id.month,
    label: formatMonthLabel(item._id.year, item._id.month),
    totalLent: roundMoney(item.totalLent),
    totalPayable: roundMoney(item.totalPayable),
    loanCount: item.loanCount,
  }));

  const monthlyCollection = monthlyCollectionAgg.map((item) => ({
    year: item._id.year,
    month: item._id.month,
    label: formatMonthLabel(item._id.year, item._id.month),
    totalCollected: roundMoney(item.totalCollected),
    paymentCount: item.paymentCount,
  }));

  const pendingReport = borrowers.filter((b) => b.remainingAmount > 0);
  const overdueReport = borrowers.filter((b) => b.status === 'overdue');

  const totals = borrowers.reduce(
    (acc, b) => {
      acc.totalLent += b.amountGiven;
      acc.totalPayable += b.totalPayable;
      acc.totalPending += b.remainingAmount;
      return acc;
    },
    { totalLent: 0, totalPayable: 0, totalCollected: 0, totalPending: 0 }
  );

  totals.totalCollected = roundMoney(
    payments.reduce((sum, p) => sum + p.paymentAmount, 0)
  );
  totals.totalLent = roundMoney(totals.totalLent);
  totals.totalPayable = roundMoney(totals.totalPayable);
  totals.totalPending = roundMoney(totals.totalPending);

  return {
    totals,
    monthlyLending,
    monthlyCollection,
    pendingReport,
    overdueReport,
    payments,
    borrowers,
  };
}

export async function generateExcelReport({ reportType = 'all', year, ownerId } = {}) {
  const data = await getReportsOverview({ year, ownerId });
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Money Lending Management System';
  workbook.created = new Date();

  const styleHeader = (sheet) => {
    const headerRow = sheet.getRow(1);
    headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    headerRow.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF0F254A' },
    };
  };

  if (reportType === 'all' || reportType === 'summary') {
    const sheet = workbook.addWorksheet('Summary');
    sheet.columns = [
      { header: 'Metric', key: 'metric', width: 32 },
      { header: 'Value (INR)', key: 'value', width: 24 },
    ];
    sheet.addRow({ metric: 'Total Principal Lent', value: data.totals.totalLent });
    sheet.addRow({ metric: 'Total Expected Payable', value: data.totals.totalPayable });
    sheet.addRow({ metric: 'Total Amount Collected', value: data.totals.totalCollected });
    sheet.addRow({ metric: 'Total Pending Amount', value: data.totals.totalPending });
    sheet.addRow({ metric: 'Pending Loans Count', value: data.pendingReport.length });
    sheet.addRow({ metric: 'Overdue Loans Count', value: data.overdueReport.length });
    styleHeader(sheet);
  }

  if (reportType === 'all' || reportType === 'monthly-lending') {
    const sheet = workbook.addWorksheet('Monthly Lending');
    sheet.columns = [
      { header: 'Month', key: 'label', width: 18 },
      { header: 'Loans Count', key: 'loanCount', width: 15 },
      { header: 'Principal Lent (INR)', key: 'totalLent', width: 22 },
      { header: 'Total Payable (INR)', key: 'totalPayable', width: 22 },
    ];
    data.monthlyLending.forEach((row) => sheet.addRow(row));
    styleHeader(sheet);
  }

  if (reportType === 'all' || reportType === 'monthly-collection') {
    const sheet = workbook.addWorksheet('Monthly Collection');
    sheet.columns = [
      { header: 'Month', key: 'label', width: 18 },
      { header: 'Payments Count', key: 'paymentCount', width: 18 },
      { header: 'Total Collected (INR)', key: 'totalCollected', width: 24 },
    ];
    data.monthlyCollection.forEach((row) => sheet.addRow(row));
    styleHeader(sheet);
  }

  if (reportType === 'all' || reportType === 'pending') {
    const sheet = workbook.addWorksheet('Pending Payments');
    sheet.columns = [
      { header: 'Borrower ID', key: 'borrowerId', width: 16 },
      { header: 'Name', key: 'name', width: 24 },
      { header: 'Phone', key: 'phone', width: 18 },
      { header: 'Amount Given', key: 'amountGiven', width: 18 },
      { header: 'Total Payable', key: 'totalPayable', width: 18 },
      { header: 'Remaining', key: 'remainingAmount', width: 18 },
      { header: 'Given Date', key: 'givenDate', width: 15 },
      { header: 'Due Date', key: 'dueDate', width: 15 },
      { header: 'Status', key: 'status', width: 14 },
    ];
    data.pendingReport.forEach((b) =>
      sheet.addRow({
        borrowerId: b.borrowerId,
        name: b.name,
        phone: b.phone || '-',
        amountGiven: b.amountGiven,
        totalPayable: b.totalPayable,
        remainingAmount: b.remainingAmount,
        givenDate: formatDisplayDate(b.givenDate),
        dueDate: formatDisplayDate(b.dueDate),
        status: b.status.toUpperCase(),
      })
    );
    styleHeader(sheet);
  }

  if (reportType === 'all' || reportType === 'overdue') {
    const sheet = workbook.addWorksheet('Overdue Payments');
    sheet.columns = [
      { header: 'Borrower ID', key: 'borrowerId', width: 16 },
      { header: 'Name', key: 'name', width: 24 },
      { header: 'Phone', key: 'phone', width: 18 },
      { header: 'Remaining Amount', key: 'remainingAmount', width: 20 },
      { header: 'Due Date', key: 'dueDate', width: 16 },
      { header: 'Notes', key: 'notes', width: 32 },
    ];
    data.overdueReport.forEach((b) =>
      sheet.addRow({
        borrowerId: b.borrowerId,
        name: b.name,
        phone: b.phone || '-',
        remainingAmount: b.remainingAmount,
        dueDate: formatDisplayDate(b.dueDate),
        notes: b.notes || '-',
      })
    );
    styleHeader(sheet);
  }

  return workbook.xlsx.writeBuffer();
}

export async function generatePdfReport({ reportType = 'all', year, ownerId } = {}) {
  const data = await getReportsOverview({ year, ownerId });

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 40, size: 'A4' });
    const chunks = [];

    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // Header banner
    doc.rect(0, 0, doc.page.width, 72).fill('#0F254A');
    doc.fillColor('#FFFFFF').fontSize(18).font('Helvetica-Bold').text('LendingPro — Financial Report', 40, 22);
    doc
      .fontSize(10)
      .font('Helvetica')
      .text(`Generated on ${formatDisplayDate(new Date())} | Filter: ${reportType.toUpperCase()}`, 40, 46);

    doc.moveDown(2.5);
    doc.fillColor('#0F254A').fontSize(13).font('Helvetica-Bold').text('Portfolio Summary', 40);
    doc.moveDown(0.4);
    doc.fillColor('#1E293B').fontSize(10).font('Helvetica');
    doc.text(`Total Principal Lent: ${formatINR(data.totals.totalLent)}`);
    doc.text(`Total Expected Payable: ${formatINR(data.totals.totalPayable)}`);
    doc.text(`Total Amount Collected: ${formatINR(data.totals.totalCollected)}`);
    doc.text(`Total Pending Amount: ${formatINR(data.totals.totalPending)}`);
    doc.text(`Pending Loans: ${data.pendingReport.length}   |   Overdue Loans: ${data.overdueReport.length}`);

    const addSection = (title, rows, renderRow) => {
      doc.moveDown(1.2);
      if (doc.y > 700) doc.addPage();
      doc.fillColor('#0F254A').fontSize(12).font('Helvetica-Bold').text(title);
      doc.moveDown(0.3);
      doc.fillColor('#334155').fontSize(9.5).font('Helvetica');
      if (rows.length === 0) {
        doc.text('No records found.');
        return;
      }
      rows.forEach((row, idx) => {
        if (doc.y > 750) doc.addPage();
        doc.text(`${idx + 1}. ${renderRow(row)}`);
      });
    };

    if (reportType === 'all' || reportType === 'monthly-lending') {
      addSection(
        'Monthly Lending Report',
        data.monthlyLending,
        (r) => `${r.label} — ${r.loanCount} loan(s) | Lent: ${formatINR(r.totalLent)} | Payable: ${formatINR(r.totalPayable)}`
      );
    }

    if (reportType === 'all' || reportType === 'monthly-collection') {
      addSection(
        'Monthly Collection Report',
        data.monthlyCollection,
        (r) => `${r.label} — ${r.paymentCount} payment(s) | Collected: ${formatINR(r.totalCollected)}`
      );
    }

    if (reportType === 'all' || reportType === 'pending') {
      addSection(
        'Pending Payments Report',
        data.pendingReport,
        (b) =>
          `${b.borrowerId} | ${b.name} (${b.phone || 'No phone'}) — Remaining: ${formatINR(b.remainingAmount)} | Due: ${formatDisplayDate(b.dueDate)} [${b.status.toUpperCase()}]`
      );
    }

    if (reportType === 'all' || reportType === 'overdue') {
      addSection(
        'Overdue Payments Report',
        data.overdueReport,
        (b) =>
          `${b.borrowerId} | ${b.name} (${b.phone || 'No phone'}) — Overdue Balance: ${formatINR(b.remainingAmount)} | Due Date: ${formatDisplayDate(b.dueDate)}`
      );
    }

    doc.end();
  });
}
