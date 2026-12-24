import crypto from 'node:crypto';
import { testConnection } from '../db.js';
import {
  BASE_CATERING_ITEMS,
  BASE_FOODS,
  BASE_SUITES,
  buildSuiteType,
} from '../seeds/baseSeedData.js';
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
      '[DEMO] PostgreSQL is unavailable in development mode; running Demo store with base seed data only.'
    );
  }
}

/**
 * حافظه حالت Demo شامل فقط داده‌های پایه (۱۳ سوئیت، ۴ غذا، ۲ نوشیدنی، تنظیمات).
 * تمام داده‌های تراکنشی/تستی (رزروها، سفارش‌ها، مراسم، هزینه‌ها، انبار، فاکتورها) خالی هستند.
 * پس از نصب PostgreSQL همین داده‌های پایه از طریق backend/scripts/seed.js منتقل می‌شوند.
 */
function createInitialStore() {
  const nowIso = new Date().toISOString();

  const suites = BASE_SUITES.map((s) => ({
    id: s.id,
    suite_number: s.id,
    name: s.name,
    suite_type: buildSuiteType(s.beds, s.bathLocation, s.isVip),
    capacity: s.beds,
    bath_location: s.bathLocation,
    is_vip: s.isVip,
    base_price: s.freeRate,
    cultural_price: s.culturalRate,
    cultural_discount: s.freeRate - s.culturalRate,
    category: s.category,
    description: s.description,
    status: 'empty',
    updated_at: nowIso,
  }));

  const foods = BASE_FOODS.map((f) => ({
    id: crypto.randomUUID(),
    slug: f.slug,
    name: f.name,
    price: f.price,
    is_active: true,
    created_at: nowIso,
    updated_at: nowIso,
  }));

  const cateringItems = BASE_CATERING_ITEMS.map((c) => ({
    id: crypto.randomUUID(),
    slug: c.slug,
    name: c.name,
    price: c.price,
    is_active: true,
    created_at: nowIso,
    updated_at: nowIso,
  }));

  const settings = DEFAULT_SETTINGS.map((item) => ({
    key: item.key,
    value: item.value,
    description: item.description,
    version: 1,
    updated_at: nowIso,
  }));

  return {
    suites,
    reservations: [],
    foods,
    foodOrders: [],
    cateringItems,
    cateringOrders: [],
    ceremonies: [],
    costs: [],
    inventoryItems: [],
    inventoryTransactions: [],
    invoices: [],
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
