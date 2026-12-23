import express from 'express';
import {
  createCost,
  deleteCost,
  listCosts,
  updateCost,
} from '../controllers/costsController.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/rbac.js';

const router = express.Router();

// تمام مسیرهای هزینه‌ها نیازمند احراز هویت هستند (Default Deny)
router.use(requireAuth);

router.get('/', requireRole('ADMIN', 'RECEPTION'), listCosts);
router.post('/', requireRole('ADMIN', 'RECEPTION'), createCost);
router.put('/:id', requireRole('ADMIN'), updateCost);
router.delete('/:id', requireRole('ADMIN'), deleteCost);

export default router;
