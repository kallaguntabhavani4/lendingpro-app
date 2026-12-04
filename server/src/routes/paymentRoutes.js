import { Router } from 'express';
import { listPayments, recordPayment } from '../controllers/paymentController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);
router.get('/', listPayments);
router.post('/', recordPayment);

export default router;
