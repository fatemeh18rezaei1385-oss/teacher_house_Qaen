import express from 'express';
import {
  createFoodOrder,
  deleteFoodOrder,
  listFoodOrders,
} from '../controllers/foodOrdersController.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/rbac.js';

const router = express.Router();

// تمام مسیرهای سفارش غذا نیازمند احراز هویت هستند (Default Deny)
router.use(requireAuth);

router.get('/', requireRole('ADMIN', 'RECEPTION'), listFoodOrders);
router.post('/', requireRole('ADMIN', 'RECEPTION'), createFoodOrder);
router.delete('/:id', requireRole('ADMIN', 'RECEPTION'), deleteFoodOrder);

export default router;
