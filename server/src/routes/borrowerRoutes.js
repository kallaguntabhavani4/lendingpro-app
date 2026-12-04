import { Router } from 'express';
import {
  createBorrower,
  deleteBorrower,
  getBorrowerDetails,
  listBorrowers,
  updateBorrower,
} from '../controllers/borrowerController.js';
import { recordPayment } from '../controllers/paymentController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);
router.get('/', listBorrowers);
router.post('/', createBorrower);
router.get('/:id', getBorrowerDetails);
router.put('/:id', updateBorrower);
router.delete('/:id', deleteBorrower);
router.post('/:id/payments', recordPayment);

export default router;
