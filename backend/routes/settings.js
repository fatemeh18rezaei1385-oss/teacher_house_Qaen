import express from 'express';
import {
  bulkUpdateSettings,
  getSetting,
  listSettings,
  updateSetting,
} from '../controllers/settingsController.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/rbac.js';

const router = express.Router();

// تمام مسیرهای تنظیمات نیازمند احراز هویت هستند (Default Deny)
router.use(requireAuth);

router.get('/', requireRole('ADMIN', 'RECEPTION'), listSettings);
router.get('/:key', requireRole('ADMIN', 'RECEPTION'), getSetting);
router.put('/', requireRole('ADMIN'), bulkUpdateSettings);
router.put('/:key', requireRole('ADMIN'), updateSetting);

export default router;
