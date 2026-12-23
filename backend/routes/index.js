import express from 'express';
import { testConnection } from '../db.js';
import authRoutes from './auth.js';
import suitesRoutes from './suites.js';
import reservationsRoutes from './reservations.js';
import foodsRoutes from './foods.js';
import foodOrdersRoutes from './foodOrders.js';
import cateringItemsRoutes from './cateringItems.js';
import cateringOrdersRoutes from './cateringOrders.js';
import ceremoniesRoutes from './ceremonies.js';
import costsRoutes from './costs.js';
import inventoryRoutes from './inventory.js';
import invoicesRoutes from './invoices.js';
import reportsRoutes from './reports.js';

const router = express.Router();

/**
 * بررسی سلامت سرور و وضعیت اتصال به پایگاه داده (بدون افشای اطلاعات حساس).
 */
router.get('/health', async (_req, res, next) => {
  try {
    const dbStatus = await testConnection();
    res.status(200).json({
      status: 'ok',
      database: dbStatus.connected ? 'connected' : 'disconnected',
    });
  } catch (err) {
    next(err);
  }
});

router.use('/auth', authRoutes);
router.use('/suites', suitesRoutes);
router.use('/reservations', reservationsRoutes);
router.use('/foods', foodsRoutes);
router.use('/food-orders', foodOrdersRoutes);
router.use('/catering-items', cateringItemsRoutes);
router.use('/catering-orders', cateringOrdersRoutes);
router.use('/ceremonies', ceremoniesRoutes);
router.use('/costs', costsRoutes);
router.use('/inventory', inventoryRoutes);
router.use('/invoices', invoicesRoutes);
router.use('/reports', reportsRoutes);

// مسیرهای ماژول‌های API در مراحل بعدی در این فایل متصل می‌شوند:
// router.use('/settings', settingsRoutes);

export default router;
