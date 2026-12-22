import express from 'express';
import {
  endSuiteCleaning,
  getSuiteById,
  listSuites,
  updateSuite,
  updateSuiteStatus,
} from '../controllers/suitesController.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/rbac.js';

const router = express.Router();

// تمام مسیرهای سوئیت نیازمند احراز هویت هستند (Default Deny)
router.use(requireAuth);

router.get('/', requireRole('ADMIN', 'RECEPTION'), listSuites);
router.get('/:id', requireRole('ADMIN', 'RECEPTION'), getSuiteById);
router.put('/:id/status', requireRole('ADMIN', 'RECEPTION'), updateSuiteStatus);
router.post('/:id/end-cleaning', requireRole('ADMIN', 'RECEPTION'), endSuiteCleaning);
router.put('/:id', requireRole('ADMIN'), updateSuite);

export default router;
