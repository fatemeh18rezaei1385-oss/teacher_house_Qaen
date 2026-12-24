import crypto from 'node:crypto';
import { testConnection } from '../db.js';
import { DEFAULT_SETTINGS } from '../services/settingsService.js';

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
      '[DEMO] PostgreSQL is unavailable in development mode; serving in-memory Demo data.'
    );
  }
}

function makeSuiteType(beds, bathLocation, isVip) {
  const bathLabel = bathLocation === 'outside' ? 'بیرون' : 'داخل';
  return `${beds} خوابه ${bathLabel}${isVip ? ' (VIP)' : ''}`;
}

function createInitialStore() {
  const nowIso = new Date().toISOString();

  // ۱۳ سوئیت مطابق seed فایل backend/schema.sql (همگی خالی در حالت بدون داده تستی)
  const rawSuites = [
    [1, 'سوئیت ۱', 3, 'inside', 'متوسط', 'سوئیت متوسط', false, 1300000, 1100000, 'empty'],
    [2, 'سوئیت ۲', 2, 'inside', 'متوسط', 'سوئیت متوسط', false, 900000, 700000, 'empty'],
    [3, 'سوئیت ۳', 2, 'inside', 'متوسط', 'سوئیت متوسط', false, 900000, 700000, 'empty'],
    [4, 'سوئیت ۴', 2, 'outside', 'اقتصادی', 'ارزان‌ترین سوئیت', false, 800000, 600000, 'empty'],
    [5, 'سوئیت ۵', 2, 'outside', 'اقتصادی', 'ارزان‌ترین سوئیت', false, 800000, 600000, 'empty'],
    [6, 'سوئیت ۶', 3, 'inside', 'متوسط', 'سوئیت متوسط', false, 1300000, 1100000, 'empty'],
    [7, 'سوئیت ۷', 3, 'inside', 'متوسط', 'سوئیت متوسط', false, 1300000, 1100000, 'empty'],
    [8, 'سوئیت ۸', 2, 'inside', 'متوسط', 'سوئیت متوسط', false, 900000, 700000, 'empty'],
    [9, 'سوئیت ۹', 2, 'inside', 'متوسط', 'سوئیت متوسط', false, 900000, 700000, 'empty'],
    [10, 'سوئیت ۱۰', 2, 'inside', 'متوسط', 'سوئیت متوسط', false, 900000, 700000, 'empty'],
    [11, 'سوئیت ۱۱', 2, 'inside', 'متوسط', 'سوئیت متوسط', false, 900000, 700000, 'empty'],
    [12, 'سوئیت ۱۲', 4, 'inside', 'VIP', 'سوئیت VIP عالی', true, 1500000, 1300000, 'empty'],
    [13, 'سوئیت ۱۳', 4, 'inside', 'VIP', 'سوئیت VIP عالی', true, 1500000, 1300000, 'empty'],
  ];

  const suites = rawSuites.map(
    ([id, name, beds, bathLocation, category, description, isVip, basePrice, culturalPrice, status]) => ({
      id,
      suite_number: id,
      name,
      suite_type: makeSuiteType(beds, bathLocation, isVip),
      capacity: beds,
      bath_location: bathLocation,
      is_vip: isVip,
      base_price: basePrice,
      cultural_price: culturalPrice,
      cultural_discount: basePrice - culturalPrice,
      category,
      description,
      status,
      updated_at: nowIso,
    })
  );

  // ۴ غذای پایه مطابق backend/schema.sql
  const foods = [
    { id: crypto.randomUUID(), slug: 'chelo-kabab', name: 'چلوکباب', price: 600000, is_active: true, created_at: nowIso, updated_at: nowIso },
    { id: crypto.randomUUID(), slug: 'chelo-morgh', name: 'چلو مرغ', price: 400000, is_active: true, created_at: nowIso, updated_at: nowIso },
    { id: crypto.randomUUID(), slug: 'joojeh-kabab', name: 'جوجه‌کباب', price: 500000, is_active: true, created_at: nowIso, updated_at: nowIso },
    { id: crypto.randomUUID(), slug: 'vaziri', name: 'وزیری', price: 700000, is_active: true, created_at: nowIso, updated_at: nowIso },
  ];

  // ۲ نوشیدنی پایه مطابق backend/schema.sql
  const cateringItems = [
    { id: crypto.randomUUID(), slug: 'drink-soda', name: 'نوشابه', price: 55000, is_active: true, created_at: nowIso, updated_at: nowIso },
    { id: crypto.randomUUID(), slug: 'drink-water', name: 'آب معدنی', price: 40000, is_active: true, created_at: nowIso, updated_at: nowIso },
  ];

  // داده‌های تراکنشی نمونه حذف شده‌اند تا تمام گزارش‌ها و سود خالص از صفر شروع شوند
  const reservations = [];
  const foodOrders = [];
  const cateringOrders = [];
  const ceremonies = [];
  const costs = [];
  const inventoryItems = [];
  const inventoryTransactions = [];
  const invoices = [];

  const settings = DEFAULT_SETTINGS.map((item) => ({
    key: item.key,
    value: item.value,
    description: item.description,
    version: 1,
    updated_at: nowIso,
  }));

  return {
    suites,
    reservations,
    foods,
    foodOrders,
    cateringItems,
    cateringOrders,
    ceremonies,
    costs,
    inventoryItems,
    inventoryTransactions,
    invoices,
    settings,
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
