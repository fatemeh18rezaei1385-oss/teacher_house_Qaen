import express from 'express';
import {
  checkInReservation,
  checkOutReservation,
  createReservation,
  deleteReservation,
  getReservationById,
  listReservations,
  updateReservation,
} from '../controllers/reservationsController.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/rbac.js';

const router = express.Router();

// تمام مسیرهای رزرو نیازمند احراز هویت هستند (Default Deny)
router.use(requireAuth);

router.get('/', requireRole('ADMIN', 'RECEPTION'), listReservations);
router.post('/', requireRole('ADMIN', 'RECEPTION'), createReservation);
router.get('/:id', requireRole('ADMIN', 'RECEPTION'), getReservationById);
router.put('/:id', requireRole('ADMIN', 'RECEPTION'), updateReservation);
router.delete('/:id', requireRole('ADMIN'), deleteReservation);
router.post('/:id/check-in', requireRole('ADMIN', 'RECEPTION'), checkInReservation);
router.post('/:id/check-out', requireRole('ADMIN', 'RECEPTION'), checkOutReservation);

export default router;
