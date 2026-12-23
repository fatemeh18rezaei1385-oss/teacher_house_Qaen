import express from 'express';
import {
  createCateringItem,
  deleteCateringItem,
  listCateringItems,
  updateCateringItem,
} from '../controllers/cateringItemsController.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/rbac.js';

const router = express.Router();

// تمام مسیرهای منوی نوشیدنی نیازمند احراز هویت هستند (Default Deny)
router.use(requireAuth);

router.get('/', requireRole('ADMIN', 'RECEPTION'), listCateringItems);
router.post('/', requireRole('ADMIN'), createCateringItem);
router.put('/:id', requireRole('ADMIN'), updateCateringItem);
router.delete('/:id', requireRole('ADMIN'), deleteCateringItem);

export default router;
