import express from 'express';
import {
  createCateringOrder,
  deleteCateringOrder,
  listCateringOrders,
} from '../controllers/cateringOrdersController.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/rbac.js';

const router = express.Router();

// تمام مسیرهای سفارش نوشیدنی نیازمند احراز هویت هستند (Default Deny)
router.use(requireAuth);

router.get('/', requireRole('ADMIN', 'RECEPTION'), listCateringOrders);
router.post('/', requireRole('ADMIN', 'RECEPTION'), createCateringOrder);
router.delete('/:id', requireRole('ADMIN', 'RECEPTION'), deleteCateringOrder);

export default router;
