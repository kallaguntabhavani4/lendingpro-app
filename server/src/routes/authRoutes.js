import { Router } from 'express';
import {
  changePassword,
  forgotPassword,
  getAlertSettings,
  getProfile,
  login,
  logout,
  register,
  resetPassword,
  testAlertEmail,
  updateAlertSettings,
} from '../controllers/authController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.post('/register', register);
router.post('/login', login);
router.post('/forgot-password', forgotPassword);
router.post('/reset-password', resetPassword);
router.post('/logout', requireAuth, logout);
router.get('/me', requireAuth, getProfile);
router.post('/change-password', requireAuth, changePassword);
router.get('/alert-settings', requireAuth, getAlertSettings);
router.put('/alert-settings', requireAuth, updateAlertSettings);
router.post('/alert-settings/test', requireAuth, testAlertEmail);

export default router;
