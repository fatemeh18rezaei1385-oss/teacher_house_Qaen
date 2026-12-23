import express from 'express';
import {
  createFood,
  deleteFood,
  listFoods,
  updateFood,
} from '../controllers/foodsController.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/rbac.js';

const router = express.Router();

// تمام مسیرهای منوی غذا نیازمند احراز هویت هستند (Default Deny)
router.use(requireAuth);

router.get('/', requireRole('ADMIN', 'RECEPTION'), listFoods);
router.post('/', requireRole('ADMIN'), createFood);
router.put('/:id', requireRole('ADMIN'), updateFood);
router.delete('/:id', requireRole('ADMIN'), deleteFood);

export default router;
