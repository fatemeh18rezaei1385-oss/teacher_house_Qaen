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
import settingsRoutes from './settings.js';
import demoRouter from '../demo/demoRouter.js';
import {
  isDatabaseConnectedCached,
  isDemoModeEnabled,
  logDemoModeOnce,
} from '../demo/demoStore.js';

const router = express.Router();

/**
 * بررسی سلامت سرور و وضعیت اتصال به پایگاه داده (بدون افشای اطلاعات حساس).
 */
router.get('/health', async (_req, res, next) => {
  try {
    const dbStatus = await testConnection();
    const payload = {
      status: 'ok',
      database: dbStatus.connected ? 'connected' : 'disconnected',
    };
    if (!dbStatus.connected && isDemoModeEnabled()) {
      payload.mode = 'demo';
    }
    res.status(200).json(payload);
  } catch (err) {
    next(err);
  }
});

router.use('/auth', authRoutes);

/**
 * در محیط development و هنگام در دسترس نبودن PostgreSQL، سایر APIها از حافظه Demo سرویس می‌گیرند.
 * با برقراری اتصال PostgreSQL، این میدلور به‌طور خودکار کنار می‌رود و هیچ داده‌ای منتقل نمی‌شود.
 */
router.use(async (req, res, next) => {
  try {
    if (!isDemoModeEnabled()) return next();
    const dbConnected = await isDatabaseConnectedCached();
    if (dbConnected) return next();
    logDemoModeOnce();
    return demoRouter(req, res, next);
  } catch (err) {
    return next(err);
  }
});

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
router.use('/settings', settingsRoutes);

export default router;
