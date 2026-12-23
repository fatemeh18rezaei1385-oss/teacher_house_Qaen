import express from 'express';
import {
  deleteAllReports,
  deleteDailyReport,
  getDailyReport,
  getMonthlyReport,
} from '../controllers/reportsController.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/rbac.js';

const router = express.Router();

// تمام مسیرهای گزارش‌ها نیازمند احراز هویت هستند (Default Deny)
router.use(requireAuth);

router.get('/daily', requireRole('ADMIN', 'RECEPTION'), getDailyReport);
router.get('/monthly', requireRole('ADMIN'), getMonthlyReport);
router.delete('/daily/:date', requireRole('ADMIN'), deleteDailyReport);
router.delete('/all', requireRole('ADMIN'), deleteAllReports);

export default router;
