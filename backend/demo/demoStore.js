import { testConnection } from '../db.js';

const DB_CHECK_TTL_MS = 5000;
let lastDbCheck = { checkedAt: 0, connected: false };
let demoStoreInstance = null;
let warnedDemoActive = false;

/**
 * حالت Demo فقط زمانی مجاز است که NODE_ENV دقیقاً برابر development باشد.
 */
export function isDemoModeEnabled() {
  return process.env.NODE_ENV === 'development';
}

/**
 * بررسی کش‌شده اتصال PostgreSQL برای جلوگیری از تأخیر در هر درخواست هنگام قطع بودن دیتابیس.
 * به محض تنظیم DATABASE_URL معتبر و برقراری اتصال، حالت Demo به‌طور خودکار غیرفعال می‌شود.
 */
export async function isDatabaseConnectedCached() {
  if (!process.env.DATABASE_URL?.trim()) {
    lastDbCheck = { checkedAt: Date.now(), connected: false };
    return false;
  }

  const now = Date.now();
  if (now - lastDbCheck.checkedAt < DB_CHECK_TTL_MS) {
    return lastDbCheck.connected;
  }

  const status = await testConnection();
  lastDbCheck = { checkedAt: now, connected: Boolean(status.connected) };
  if (lastDbCheck.connected) {
    warnedDemoActive = false;
  }
  return lastDbCheck.connected;
}

export function resetDbConnectionCache() {
  lastDbCheck = { checkedAt: 0, connected: false };
}

export function logDemoModeOnce() {
  if (!warnedDemoActive) {
    warnedDemoActive = true;
    console.warn(
      '[DEMO] PostgreSQL is unavailable in development mode; running empty in-memory Demo store.'
    );
  }
}

/**
 * حافظه کاملاً خالی برای حالت Demo (بدون هیچ داده نمونه یا Mock).
 * تمام داده‌های ثبت‌شده توسط کاربر فقط در حافظه موقت سرور نگهداری می‌شوند و با ری‌استارت پاک می‌شوند.
 */
function createInitialStore() {
  return {
    suites: [],
    reservations: [],
    foods: [],
    foodOrders: [],
    cateringItems: [],
    cateringOrders: [],
    ceremonies: [],
    costs: [],
    inventoryItems: [],
    inventoryTransactions: [],
    invoices: [],
    settings: [],
  };
}

export function getDemoStore() {
  if (!demoStoreInstance) {
    demoStoreInstance = createInitialStore();
  }
  return demoStoreInstance;
}

export function resetDemoStore() {
  demoStoreInstance = createInitialStore();
  return demoStoreInstance;
}
