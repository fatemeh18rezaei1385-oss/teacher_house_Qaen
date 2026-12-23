import express from 'express';
import {
  listPaidInvoices,
  previewInvoice,
  searchInvoices,
  settleInvoice,
} from '../controllers/invoicesController.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/rbac.js';

const router = express.Router();

// تمام مسیرهای فاکتور و تسویه نیازمند احراز هویت هستند (Default Deny)
router.use(requireAuth);

router.get('/search', requireRole('ADMIN', 'RECEPTION'), searchInvoices);
router.post('/preview', requireRole('ADMIN', 'RECEPTION'), previewInvoice);
router.post('/settle', requireRole('ADMIN', 'RECEPTION'), settleInvoice);
router.get('/paid', requireRole('ADMIN', 'RECEPTION'), listPaidInvoices);

export default router;
