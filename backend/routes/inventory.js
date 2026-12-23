import express from 'express';
import {
  createInventoryItem,
  createInventoryTransaction,
  deleteInventoryItem,
  listInventory,
  listItemTransactions,
  updateInventoryItem,
} from '../controllers/inventoryController.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/rbac.js';

const router = express.Router();

// تمام مسیرهای انبار نیازمند احراز هویت هستند (Default Deny)
router.use(requireAuth);

router.post('/transactions', requireRole('ADMIN', 'RECEPTION'), createInventoryTransaction);
router.get('/', requireRole('ADMIN', 'RECEPTION'), listInventory);
router.post('/', requireRole('ADMIN'), createInventoryItem);
router.get('/:id/transactions', requireRole('ADMIN', 'RECEPTION'), listItemTransactions);
router.put('/:id', requireRole('ADMIN'), updateInventoryItem);
router.delete('/:id', requireRole('ADMIN'), deleteInventoryItem);

export default router;
