import { Router } from 'express';
import { exportExcel, exportPdf, getReports } from '../controllers/reportController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);
router.get('/', getReports);
router.get('/export/excel', exportExcel);
router.get('/export/pdf', exportPdf);

export default router;
