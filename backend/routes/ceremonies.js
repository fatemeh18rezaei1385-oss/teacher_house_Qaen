import express from 'express';
import {
  createCeremony,
  deleteCeremony,
  getCeremonyById,
  getCeremonyReminders,
  listCeremonies,
  updateCeremony,
} from '../controllers/ceremoniesController.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/rbac.js';

const router = express.Router();

// تمام مسیرهای مراسم نیازمند احراز هویت هستند (Default Deny)
router.use(requireAuth);

// مسیر reminders باید قبل از /:id ثبت شود تا به‌اشتباه به‌عنوان UUID تفسیر نشود
router.get('/reminders', requireRole('ADMIN', 'RECEPTION'), getCeremonyReminders);
router.get('/', requireRole('ADMIN', 'RECEPTION'), listCeremonies);
router.post('/', requireRole('ADMIN', 'RECEPTION'), createCeremony);
router.get('/:id', requireRole('ADMIN', 'RECEPTION'), getCeremonyById);
router.put('/:id', requireRole('ADMIN', 'RECEPTION'), updateCeremony);
router.delete('/:id', requireRole('ADMIN'), deleteCeremony);

export default router;
