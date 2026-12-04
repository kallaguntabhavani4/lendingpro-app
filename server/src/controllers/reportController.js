import {
  generateExcelReport,
  generatePdfReport,
  getReportsOverview,
} from '../services/reportService.js';

export async function getReports(req, res, next) {
  try {
    const year = req.query.year ? Number(req.query.year) : undefined;
    const report = await getReportsOverview({ year, ownerId: req.admin._id });
    res.json(report);
  } catch (err) {
    next(err);
  }
}

export async function exportExcel(req, res, next) {
  try {
    const reportType = req.query.type || 'all';
    const year = req.query.year ? Number(req.query.year) : undefined;
    const buffer = await generateExcelReport({ reportType, year, ownerId: req.admin._id });

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="lending-report-${reportType}.xlsx"`
    );
    res.send(Buffer.from(buffer));
  } catch (err) {
    next(err);
  }
}

export async function exportPdf(req, res, next) {
  try {
    const reportType = req.query.type || 'all';
    const year = req.query.year ? Number(req.query.year) : undefined;
    const buffer = await generatePdfReport({ reportType, year, ownerId: req.admin._id });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="lending-report-${reportType}.pdf"`
    );
    res.send(buffer);
  } catch (err) {
    next(err);
  }
}
