import crypto from 'node:crypto';
import { testConnection } from '../db.js';
import { DEFAULT_SETTINGS } from '../services/settingsService.js';
import { calculateNights, parseReservationDate } from '../utils/jalaliDate.js';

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

function tehranDateIso(offsetDays = 0) {
  const date = new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tehran',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function makeSuiteType(beds, bathLocation, isVip) {
  const bathLabel = bathLocation === 'outside' ? 'بیرون' : 'داخل';
  return `${beds} خوابه ${bathLabel}${isVip ? ' (VIP)' : ''}`;
}

function createInitialStore() {
  const nowIso = new Date().toISOString();
  const todayGreg = tehranDateIso(0);
  const tomorrowGreg = tehranDateIso(1);
  const twoDaysGreg = tehranDateIso(2);
  const yesterdayGreg = tehranDateIso(-1);

  const today = parseReservationDate(todayGreg);
  const tomorrow = parseReservationDate(tomorrowGreg);
  const twoDays = parseReservationDate(twoDaysGreg);
  const yesterday = parseReservationDate(yesterdayGreg);

  // ۱۳ سوئیت مطابق seed فایل backend/schema.sql
  const rawSuites = [
    [1, 'سوئیت ۱', 3, 'inside', 'متوسط', 'سوئیت متوسط', false, 1300000, 1100000, 'occupied'],
    [2, 'سوئیت ۲', 2, 'inside', 'متوسط', 'سوئیت متوسط', false, 900000, 700000, 'empty'],
    [3, 'سوئیت ۳', 2, 'inside', 'متوسط', 'سوئیت متوسط', false, 900000, 700000, 'empty'],
    [4, 'سوئیت ۴', 2, 'outside', 'اقتصادی', 'ارزان‌ترین سوئیت', false, 800000, 600000, 'cleaning'],
    [5, 'سوئیت ۵', 2, 'outside', 'اقتصادی', 'ارزان‌ترین سوئیت', false, 800000, 600000, 'empty'],
    [6, 'سوئیت ۶', 3, 'inside', 'متوسط', 'سوئیت متوسط', false, 1300000, 1100000, 'empty'],
    [7, 'سوئیت ۷', 3, 'inside', 'متوسط', 'سوئیت متوسط', false, 1300000, 1100000, 'empty'],
    [8, 'سوئیت ۸', 2, 'inside', 'متوسط', 'سوئیت متوسط', false, 900000, 700000, 'empty'],
    [9, 'سوئیت ۹', 2, 'inside', 'متوسط', 'سوئیت متوسط', false, 900000, 700000, 'empty'],
    [10, 'سوئیت ۱۰', 2, 'inside', 'متوسط', 'سوئیت متوسط', false, 900000, 700000, 'empty'],
    [11, 'سوئیت ۱۱', 2, 'inside', 'متوسط', 'سوئیت متوسط', false, 900000, 700000, 'empty'],
    [12, 'سوئیت ۱۲', 4, 'inside', 'VIP', 'سوئیت VIP عالی', true, 1500000, 1300000, 'occupied'],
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

  // ۴ غذای نمونه مطابق backend/schema.sql
  const foods = [
    { id: crypto.randomUUID(), slug: 'chelo-kabab', name: 'چلوکباب', price: 600000, is_active: true, created_at: nowIso, updated_at: nowIso },
    { id: crypto.randomUUID(), slug: 'chelo-morgh', name: 'چلو مرغ', price: 400000, is_active: true, created_at: nowIso, updated_at: nowIso },
    { id: crypto.randomUUID(), slug: 'joojeh-kabab', name: 'جوجه‌کباب', price: 500000, is_active: true, created_at: nowIso, updated_at: nowIso },
    { id: crypto.randomUUID(), slug: 'vaziri', name: 'وزیری', price: 700000, is_active: true, created_at: nowIso, updated_at: nowIso },
  ];

  // ۲ نوشیدنی نمونه مطابق backend/schema.sql
  const cateringItems = [
    { id: crypto.randomUUID(), slug: 'drink-soda', name: 'نوشابه', price: 55000, is_active: true, created_at: nowIso, updated_at: nowIso },
    { id: crypto.randomUUID(), slug: 'drink-water', name: 'آب معدنی', price: 40000, is_active: true, created_at: nowIso, updated_at: nowIso },
  ];

  const res1Nights = Math.max(calculateNights(today, twoDays), 2);
  const res2Nights = Math.max(calculateNights(today, tomorrow), 1);

  const reservations = [
    {
      id: crypto.randomUUID(),
      suite_id: 1,
      suite_name: 'سوئیت ۱',
      guest_name: 'علی محمدی',
      guest_phone: '09151112233',
      is_cultural: true,
      check_in_date: today.jalali,
      check_out_date: twoDays.jalali,
      check_in_gregorian: today.gregorian,
      check_out_gregorian: twoDays.gregorian,
      check_in_time: '14:00',
      check_out_time: '12:00',
      nights_count: res1Nights,
      unit_free_rate_snapshot: 1300000,
      base_amount: res1Nights * 1300000,
      cultural_discount_amount: res1Nights * 200000,
      manual_discount_percent: 0,
      manual_discount_amount: 0,
      final_amount: res1Nights * 1100000,
      status: 'active',
      cancel_reason: null,
      notes: 'رزرو نمونه حالت Demo',
      invoice_id: null,
      checked_out_at: null,
      settled_at: null,
      cleaned_at: null,
      created_by: '00000000-0000-0000-0000-000000000000',
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: crypto.randomUUID(),
      suite_id: 12,
      suite_name: 'سوئیت ۱۲',
      guest_name: 'سارا حسینی',
      guest_phone: '09154445566',
      is_cultural: false,
      check_in_date: today.jalali,
      check_out_date: tomorrow.jalali,
      check_in_gregorian: today.gregorian,
      check_out_gregorian: tomorrow.gregorian,
      check_in_time: '14:00',
      check_out_time: '12:00',
      nights_count: res2Nights,
      unit_free_rate_snapshot: 1500000,
      base_amount: res2Nights * 1500000,
      cultural_discount_amount: 0,
      manual_discount_percent: 0,
      manual_discount_amount: 0,
      final_amount: res2Nights * 1500000,
      status: 'active',
      cancel_reason: null,
      notes: 'مهمان VIP نمونه',
      invoice_id: null,
      checked_out_at: null,
      settled_at: null,
      cleaned_at: null,
      created_by: '00000000-0000-0000-0000-000000000000',
      created_at: nowIso,
      updated_at: nowIso,
    },
  ];

  const foodOrders = [
    {
      id: crypto.randomUUID(),
      reservation_id: reservations[0].id,
      food_id: foods[0].id,
      food_name: foods[0].name,
      unit_price: foods[0].price,
      customer_name: reservations[0].guest_name,
      phone: reservations[0].guest_phone,
      quantity: 2,
      is_cultural: true,
      base_amount: 1200000,
      cultural_discount_amount: 120000,
      manual_discount_percent: 0,
      manual_discount_amount: 0,
      final_amount: 1080000,
      order_date_jalali: today.jalali,
      is_settled: false,
      invoice_id: null,
      created_by: '00000000-0000-0000-0000-000000000000',
      created_at: nowIso,
      updated_at: nowIso,
    },
  ];

  const cateringOrders = [
    {
      id: crypto.randomUUID(),
      reservation_id: reservations[0].id,
      item_id: cateringItems[0].id,
      item_name: cateringItems[0].name,
      unit_price: cateringItems[0].price,
      customer_name: reservations[0].guest_name,
      phone: reservations[0].guest_phone,
      quantity: 4,
      is_cultural: true,
      base_amount: 220000,
      cultural_discount_amount: 22000,
      manual_discount_percent: 0,
      manual_discount_amount: 0,
      final_amount: 198000,
      order_date_jalali: today.jalali,
      is_settled: false,
      invoice_id: null,
      created_by: '00000000-0000-0000-0000-000000000000',
      created_at: nowIso,
      updated_at: nowIso,
    },
  ];

  const meetingStart = new Date(`${today.gregorian}T10:00:00+03:30`);
  const meetingEnd = new Date(meetingStart.getTime() + 3 * 60 * 60 * 1000);
  const weddingStart = new Date(`${tomorrow.gregorian}T17:00:00+03:30`);
  const weddingEnd = new Date(weddingStart.getTime() + 4 * 60 * 60 * 1000);

  const ceremonies = [
    {
      id: crypto.randomUUID(),
      ceremony_type: 'office',
      event_type: 'meeting',
      event_label: 'جلسه اداری',
      customer_name: 'اداره آموزش و پرورش',
      customer_phone: '09157778899',
      event_date_jalali: today.jalali,
      start_datetime: meetingStart.toISOString(),
      end_datetime: meetingEnd.toISOString(),
      duration_hours: 3,
      guests_count: 30,
      has_food: false,
      foods: [],
      is_cultural: true,
      hourly_rate: 1000000,
      hourly_cost: 3000000,
      per_person_reception: 30000,
      reception_amount: 900000,
      food_amount: 0,
      base_amount: 3900000,
      cultural_discount_amount: 390000,
      manual_discount_percent: 0,
      manual_discount_amount: 0,
      final_amount: 3510000,
      status: 'scheduled',
      is_settled: false,
      cancel_reason: null,
      invoice_id: null,
      created_by: '00000000-0000-0000-0000-000000000000',
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: crypto.randomUUID(),
      ceremony_type: 'wedding',
      event_type: 'ceremony',
      event_label: 'مراسم شادی',
      customer_name: 'مهدی رضوی',
      customer_phone: '09159990011',
      event_date_jalali: tomorrow.jalali,
      start_datetime: weddingStart.toISOString(),
      end_datetime: weddingEnd.toISOString(),
      duration_hours: 4,
      guests_count: 80,
      has_food: true,
      foods: [{ food_id: foods[0].id, name: foods[0].name, unit_price: foods[0].price, quantity: 80, total: 48000000 }],
      is_cultural: true,
      hourly_rate: 0,
      hourly_cost: 0,
      per_person_reception: 50000,
      reception_amount: 4000000,
      food_amount: 48000000,
      base_amount: 52000000,
      cultural_discount_amount: 5200000,
      manual_discount_percent: 0,
      manual_discount_amount: 0,
      final_amount: 46800000,
      status: 'scheduled',
      is_settled: false,
      cancel_reason: null,
      invoice_id: null,
      created_by: '00000000-0000-0000-0000-000000000000',
      created_at: nowIso,
      updated_at: nowIso,
    },
  ];

  const costs = [
    {
      id: crypto.randomUUID(),
      cost_type: 'bills',
      cost_type_label: 'قبوض',
      amount: 450000,
      cost_date: today.jalali,
      cost_date_gregorian: today.gregorian,
      description: 'قبض برق ساختمان اصلی (نمونه)',
      created_by: '00000000-0000-0000-0000-000000000000',
      deleted_at: null,
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: crypto.randomUUID(),
      cost_type: 'consumables',
      cost_type_label: 'لوازم مصرفی',
      amount: 320000,
      cost_date: today.jalali,
      cost_date_gregorian: today.gregorian,
      description: 'خرید مواد شوینده و دستمال (نمونه)',
      created_by: '00000000-0000-0000-0000-000000000000',
      deleted_at: null,
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: crypto.randomUUID(),
      cost_type: 'repairs',
      cost_type_label: 'تعمیرات',
      amount: 600000,
      cost_date: yesterday.jalali,
      cost_date_gregorian: yesterday.gregorian,
      description: 'سرویس کولر سوئیت ۴ (نمونه)',
      created_by: '00000000-0000-0000-0000-000000000000',
      deleted_at: null,
      created_at: nowIso,
      updated_at: nowIso,
    },
  ];

  const invRiceId = crypto.randomUUID();
  const invOilId = crypto.randomUUID();
  const invTeaId = crypto.randomUUID();
  const invSoapId = crypto.randomUUID();

  const inventoryItems = [
    { id: invRiceId, name: 'برنج ایرانی', unit: 'کیلوگرم', current_stock: 45, min_stock: 15, is_active: true, created_at: nowIso, updated_at: nowIso },
    { id: invOilId, name: 'روغن مایع', unit: 'بطری', current_stock: 4, min_stock: 6, is_active: true, created_at: nowIso, updated_at: nowIso },
    { id: invTeaId, name: 'چای خشک', unit: 'بسته', current_stock: 10, min_stock: 5, is_active: true, created_at: nowIso, updated_at: nowIso },
    { id: invSoapId, name: 'مایع ظرف‌شویی', unit: 'لیتر', current_stock: 2, min_stock: 4, is_active: true, created_at: nowIso, updated_at: nowIso },
  ];

  const inventoryTransactions = [
    {
      id: crypto.randomUUID(),
      item_id: invRiceId,
      item_name: 'برنج ایرانی',
      unit: 'کیلوگرم',
      transaction_type: 'in',
      quantity: 50,
      tx_date_jalali: today.jalali,
      description: 'موجودی اولیه انبار (نمونه)',
      created_by: '00000000-0000-0000-0000-000000000000',
      created_at: nowIso,
    },
    {
      id: crypto.randomUUID(),
      item_id: invRiceId,
      item_name: 'برنج ایرانی',
      unit: 'کیلوگرم',
      transaction_type: 'out',
      quantity: 5,
      tx_date_jalali: today.jalali,
      description: 'مصرف آشپزخانه (نمونه)',
      created_by: '00000000-0000-0000-0000-000000000000',
      created_at: nowIso,
    },
  ];

  const invoices = [
    {
      id: crypto.randomUUID(),
      invoice_number: `DEMO-${today.jalali.replaceAll('/', '')}-001`,
      customer_name: 'حسین کریمی',
      customer_phone: '09152223344',
      base_amount: 1800000,
      discount_amount: 400000,
      final_amount: 1400000,
      payment_method: 'card',
      payment_reference: 'DEMO-CARD-1001',
      payment_date: today.jalali,
      paid_at: nowIso,
      deleted_at: null,
      created_at: nowIso,
    },
  ];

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
