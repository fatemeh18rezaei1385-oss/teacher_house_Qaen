import crypto from 'node:crypto';
import express from 'express';
import { requireAuth } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { requireRole } from '../middleware/rbac.js';
import {
  CEREMONY_DB_TO_API_TYPE,
  calculateCeremonyPricing,
  resolveCeremonyRates,
  resolveCeremonyType,
} from '../services/ceremonyPricingService.js';
import {
  calculateOrderLinePricing,
  calculateSuiteReservationPricing,
} from '../services/pricingService.js';
import {
  classifySettingValue,
  validateBulkSettingsPayload,
  validateSettingKey,
} from '../services/settingsService.js';
import {
  calculateNights,
  getTodayJalali,
  parseReservationDate,
} from '../utils/jalaliDate.js';
import { normalizeDigits, normalizePhone } from '../utils/normalizeDigits.js';
import { getDemoStore } from './demoStore.js';

const router = express.Router();

const COST_TYPE_LABELS = Object.freeze({
  bills: 'قبوض',
  salary: 'حقوق پرسنل',
  repairs: 'تعمیرات',
  waste: 'ضایعات و حمل',
  insurance: 'بیمه',
  consumables: 'لوازم مصرفی',
  other: 'سایر',
});

const VALID_SUITE_STATUSES = new Set(['empty', 'occupied', 'cleaning']);
const VALID_RES_STATUSES = new Set(['active', 'checked_out', 'settled', 'cancelled']);
const VALID_PAYMENT_METHODS = new Set(['cash', 'card', 'cheque', 'online_demo']);

function getSettingsMap(store) {
  const map = Object.create(null);
  for (const s of store.settings) {
    map[s.key] = s.value;
  }
  return { ...map };
}

function getTehranJalaliFromDate(dateObj) {
  const tehranIso = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tehran',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(dateObj);
  return parseReservationDate(tehranIso)?.jalali || getTodayJalali();
}

function hasDateOverlap(aStart, aEnd, bStart, bEnd) {
  return aStart < bEnd && bStart < aEnd;
}

function formatDemoItem(item) {
  return {
    ...item,
    is_low_stock: Boolean(item.is_active) && Number(item.current_stock) <= Number(item.min_stock),
  };
}

function buildCustomerInvoiceSummary(store, customerName = '', customerPhone = '') {
  const normName = String(customerName || '').trim().toLowerCase();
  const normPhone = normalizePhone(customerPhone);

  const matchesCustomer = (name, phone) => {
    const p = normalizePhone(phone || '');
    const n = String(name || '').trim().toLowerCase();
    if (normPhone && p === normPhone) return true;
    if (normName && n === normName) return true;
    return false;
  };

  const reservations = store.reservations.filter(
    (r) =>
      (r.status === 'active' || r.status === 'checked_out') &&
      !r.invoice_id &&
      matchesCustomer(r.guest_name, r.guest_phone)
  );
  const foodOrders = store.foodOrders.filter(
    (f) => !f.is_settled && matchesCustomer(f.customer_name, f.phone)
  );
  const cateringOrders = store.cateringOrders.filter(
    (c) => !c.is_settled && matchesCustomer(c.customer_name, c.phone)
  );
  const ceremonies = store.ceremonies.filter(
    (h) =>
      !h.is_settled &&
      h.status !== 'cancelled' &&
      matchesCustomer(h.customer_name, h.customer_phone)
  );

  const items = [];
  let baseAmount = 0;
  let culturalDiscountAmount = 0;
  let manualDiscountAmount = 0;
  let isCultural = false;

  for (const r of reservations) {
    baseAmount += r.base_amount;
    culturalDiscountAmount += r.cultural_discount_amount;
    manualDiscountAmount += r.manual_discount_amount;
    if (r.is_cultural) isCultural = true;
    items.push({
      kind: 'suite',
      source_id: r.id,
      description: `اقامت ${r.suite_name}`,
      sub_description: `${r.check_in_date} تا ${r.check_out_date}`,
      quantity_label: `${r.nights_count} شب`,
      unit_price: r.unit_free_rate_snapshot,
      discount_amount: r.cultural_discount_amount + r.manual_discount_amount,
      total_price: r.final_amount,
    });
  }

  for (const f of foodOrders) {
    baseAmount += f.base_amount;
    culturalDiscountAmount += f.cultural_discount_amount;
    manualDiscountAmount += f.manual_discount_amount;
    if (f.is_cultural) isCultural = true;
    items.push({
      kind: 'food',
      source_id: f.id,
      description: f.food_name,
      sub_description: `سفارش غذا (${f.order_date_jalali})`,
      quantity_label: `${f.quantity} پرس`,
      unit_price: f.unit_price,
      discount_amount: f.cultural_discount_amount + f.manual_discount_amount,
      total_price: f.final_amount,
    });
  }

  for (const c of cateringOrders) {
    baseAmount += c.base_amount;
    culturalDiscountAmount += c.cultural_discount_amount;
    manualDiscountAmount += c.manual_discount_amount;
    if (c.is_cultural) isCultural = true;
    items.push({
      kind: 'catering',
      source_id: c.id,
      description: c.item_name,
      sub_description: `سفارش پذیرایی (${c.order_date_jalali})`,
      quantity_label: `${c.quantity} عدد`,
      unit_price: c.unit_price,
      discount_amount: c.cultural_discount_amount + c.manual_discount_amount,
      total_price: c.final_amount,
    });
  }

  for (const h of ceremonies) {
    baseAmount += h.base_amount;
    culturalDiscountAmount += h.cultural_discount_amount;
    manualDiscountAmount += h.manual_discount_amount;
    if (h.is_cultural) isCultural = true;
    items.push({
      kind: 'ceremony',
      source_id: h.id,
      description: `${h.event_label} (${h.event_date_jalali})`,
      sub_description: h.has_food ? 'با غذا (نرخ ساعتی صفر)' : 'بدون غذا',
      quantity_label: `${h.duration_hours} ساعت / ${h.guests_count} نفر`,
      unit_price: h.base_amount,
      discount_amount: h.cultural_discount_amount + h.manual_discount_amount,
      total_price: h.final_amount,
    });
  }

  const totalDiscount = culturalDiscountAmount + manualDiscountAmount;
  const finalAmount = Math.max(baseAmount - totalDiscount, 0);

  return {
    customer_name:
      customerName ||
      reservations[0]?.guest_name ||
      foodOrders[0]?.customer_name ||
      cateringOrders[0]?.customer_name ||
      ceremonies[0]?.customer_name ||
      '',
    customer_phone:
      normPhone ||
      reservations[0]?.guest_phone ||
      foodOrders[0]?.phone ||
      cateringOrders[0]?.phone ||
      ceremonies[0]?.customer_phone ||
      null,
    is_cultural: isCultural,
    base_amount: baseAmount,
    cultural_discount_amount: culturalDiscountAmount,
    manual_discount_amount: manualDiscountAmount,
    discount_amount: totalDiscount,
    final_amount: finalAmount,
    items,
    reservations,
    food_orders: foodOrders,
    catering_orders: cateringOrders,
    ceremonies,
    counts: {
      reservations: reservations.length,
      food_orders: foodOrders.length,
      catering_orders: cateringOrders.length,
      ceremonies: ceremonies.length,
    },
  };
}

// تمام مسیرهای Demo همچنان نیازمند احراز هویت JWT هستند (Default Deny)
router.use(requireAuth);
router.use((_req, res, next) => {
  res.setHeader('X-Demo-Mode', 'true');
  next();
});

// ---------------------------------------------------------------------------
// Suites
// ---------------------------------------------------------------------------
router.get('/suites', requireRole('ADMIN', 'RECEPTION'), (req, res) => {
  const store = getDemoStore();
  const status = typeof req.query?.status === 'string' ? req.query.status.trim() : '';
  const items = status
    ? store.suites.filter((s) => s.status === status)
    : store.suites;
  return res.status(200).json(items);
});

router.post('/suites', requireRole('ADMIN'), (req, res, next) => {
  const store = getDemoStore();
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const basePrice = Number(req.body?.base_price);
  const culturalPrice = req.body?.cultural_price !== undefined ? Number(req.body.cultural_price) : basePrice;
  const capacity = Number.parseInt(String(req.body?.capacity ?? 2), 10);

  if (!name) return next(new AppError('نام سوئیت الزامی است.', 400, 'VALIDATION_ERROR'));
  if (!Number.isFinite(basePrice) || basePrice < 0) {
    return next(new AppError('نرخ پایه سوئیت باید عدد غیرمنفی باشد.', 400, 'VALIDATION_ERROR'));
  }
  if (!Number.isFinite(culturalPrice) || culturalPrice < 0 || culturalPrice > basePrice) {
    return next(new AppError('نرخ فرهنگی باید بین ۰ و نرخ پایه باشد.', 400, 'VALIDATION_ERROR'));
  }
  if (!Number.isInteger(capacity) || capacity < 1) {
    return next(new AppError('ظرفیت سوئیت باید عدد صحیح مثبت باشد.', 400, 'VALIDATION_ERROR'));
  }

  const nextId = store.suites.reduce((max, s) => Math.max(max, Number(s.id) || 0), 0) + 1;
  const bathLocation = req.body?.bath_location === 'outside' ? 'outside' : 'inside';
  const isVip = Boolean(req.body?.is_vip);
  const nowIso = new Date().toISOString();

  const suite = {
    id: nextId,
    suite_number: nextId,
    name,
    suite_type: `${capacity} خوابه ${bathLocation === 'outside' ? 'بیرون' : 'داخل'}${isVip ? ' (VIP)' : ''}`,
    capacity,
    bath_location: bathLocation,
    is_vip: isVip,
    base_price: Math.round(basePrice),
    cultural_price: Math.round(culturalPrice),
    cultural_discount: Math.round(basePrice - culturalPrice),
    category: typeof req.body?.category === 'string' && req.body.category.trim() ? req.body.category.trim() : (isVip ? 'VIP' : 'متوسط'),
    description: typeof req.body?.description === 'string' ? req.body.description.trim() : '',
    status: 'empty',
    updated_at: nowIso,
  };
  store.suites.push(suite);
  return res.status(201).json(suite);
});

router.get('/suites/:id', requireRole('ADMIN', 'RECEPTION'), (req, res, next) => {
  const id = Number.parseInt(normalizeDigits(req.params.id), 10);
  const suite = getDemoStore().suites.find((s) => s.id === id);
  if (!suite) return next(new AppError('سوئیت مورد نظر یافت نشد.', 404, 'NOT_FOUND'));
  return res.status(200).json(suite);
});

router.put('/suites/:id/status', requireRole('ADMIN', 'RECEPTION'), (req, res, next) => {
  const id = Number.parseInt(normalizeDigits(req.params.id), 10);
  const nextStatus = typeof req.body?.status === 'string' ? req.body.status.trim() : '';
  if (!VALID_SUITE_STATUSES.has(nextStatus)) {
    return next(new AppError('وضعیت سوئیت نامعتبر است.', 400, 'VALIDATION_ERROR'));
  }
  const suite = getDemoStore().suites.find((s) => s.id === id);
  if (!suite) return next(new AppError('سوئیت مورد نظر یافت نشد.', 404, 'NOT_FOUND'));
  if (req.user.role === 'RECEPTION' && !(suite.status === 'cleaning' && nextStatus === 'empty')) {
    return next(new AppError('دسترسی غیرمجاز برای تغییر وضعیت سوئیت.', 403, 'FORBIDDEN'));
  }
  suite.status = nextStatus;
  suite.updated_at = new Date().toISOString();
  return res.status(200).json(suite);
});

router.post('/suites/:id/end-cleaning', requireRole('ADMIN', 'RECEPTION'), (req, res, next) => {
  const id = Number.parseInt(normalizeDigits(req.params.id), 10);
  const suite = getDemoStore().suites.find((s) => s.id === id);
  if (!suite) return next(new AppError('سوئیت مورد نظر یافت نشد.', 404, 'NOT_FOUND'));
  if (suite.status !== 'cleaning') {
    return next(new AppError('سوئیت در وضعیت نظافت نیست.', 409, 'INVALID_STATE_TRANSITION'));
  }
  suite.status = 'empty';
  suite.updated_at = new Date().toISOString();
  return res.status(200).json(suite);
});

router.put('/suites/:id', requireRole('ADMIN'), (req, res, next) => {
  const id = Number.parseInt(normalizeDigits(req.params.id), 10);
  const suite = getDemoStore().suites.find((s) => s.id === id);
  if (!suite) return next(new AppError('سوئیت مورد نظر یافت نشد.', 404, 'NOT_FOUND'));
  const basePrice = req.body?.base_price !== undefined ? Number(req.body.base_price) : suite.base_price;
  const culturalPrice =
    req.body?.cultural_price !== undefined
      ? Number(req.body.cultural_price)
      : req.body?.cultural_discount !== undefined
        ? basePrice - Number(req.body.cultural_discount)
        : suite.cultural_price;
  if (!Number.isSafeInteger(basePrice) || basePrice <= 0 || !Number.isSafeInteger(culturalPrice) || culturalPrice <= 0 || culturalPrice > basePrice) {
    return next(new AppError('نرخ‌های سوئیت نامعتبر است.', 400, 'VALIDATION_ERROR'));
  }
  suite.base_price = basePrice;
  suite.cultural_price = culturalPrice;
  suite.cultural_discount = basePrice - culturalPrice;
  if (typeof req.body?.category === 'string' && req.body.category.trim()) {
    suite.category = req.body.category.trim().slice(0, 32);
  }
  suite.updated_at = new Date().toISOString();
  return res.status(200).json(suite);
});

// ---------------------------------------------------------------------------
// Reservations
// ---------------------------------------------------------------------------
router.get('/reservations', requireRole('ADMIN', 'RECEPTION'), (req, res) => {
  const store = getDemoStore();
  let items = [...store.reservations];
  if (typeof req.query?.status === 'string' && VALID_RES_STATUSES.has(req.query.status.trim())) {
    items = items.filter((r) => r.status === req.query.status.trim());
  }
  if (req.query?.suite_id !== undefined) {
    const suiteId = Number.parseInt(normalizeDigits(req.query.suite_id), 10);
    items = items.filter((r) => r.suite_id === suiteId);
  }
  if (req.query?.date !== undefined) {
    const parsed = parseReservationDate(String(req.query.date));
    if (parsed) {
      items = items.filter(
        (r) => r.check_in_gregorian <= parsed.gregorian && parsed.gregorian < r.check_out_gregorian
      );
    }
  }
  return res.status(200).json(items);
});

router.post('/reservations', requireRole('ADMIN', 'RECEPTION'), (req, res, next) => {
  try {
    const store = getDemoStore();
    const suiteId = Number.parseInt(normalizeDigits(String(req.body?.suite_id ?? '')), 10);
    const suite = store.suites.find((s) => s.id === suiteId);
    if (!suite) throw new AppError('سوئیت مورد نظر یافت نشد.', 404, 'NOT_FOUND');

    const guestName = typeof req.body?.guest_name === 'string' ? req.body.guest_name.trim() : '';
    const guestPhone = normalizePhone(req.body?.guest_phone);
    if (guestName.length < 2) throw new AppError('نام مهمان نامعتبر است.', 400, 'VALIDATION_ERROR');
    if (!/^0?\d{10}$/.test(guestPhone)) throw new AppError('شماره تماس مهمان نامعتبر است.', 400, 'VALIDATION_ERROR');

    const checkIn = parseReservationDate(String(req.body?.check_in_date || ''));
    const checkOut = parseReservationDate(String(req.body?.check_out_date || ''));
    if (!checkIn || !checkOut) throw new AppError('تاریخ ورود یا خروج نامعتبر است.', 400, 'VALIDATION_ERROR');

    const nights = calculateNights(checkIn, checkOut);
    if (nights < 1) throw new AppError('تاریخ خروج باید بعد از تاریخ ورود باشد.', 400, 'VALIDATION_ERROR');

    const overlap = store.reservations.some(
      (r) =>
        r.suite_id === suiteId &&
        (r.status === 'active' || r.status === 'checked_out') &&
        hasDateOverlap(r.check_in_gregorian, r.check_out_gregorian, checkIn.gregorian, checkOut.gregorian)
    );
    if (overlap) throw new AppError('این سوئیت در این تاریخ رزرو شده است', 409, 'CONFLICT');

    const pricing = calculateSuiteReservationPricing({
      nights,
      freeRate: suite.base_price,
      culturalRate: suite.cultural_price,
      isCultural: Boolean(req.body?.is_cultural),
      manualDiscountPercent: Number(req.body?.manual_discount_percent || 0),
    });

    const nowIso = new Date().toISOString();
    const record = {
      id: crypto.randomUUID(),
      suite_id: suiteId,
      suite_name: suite.name,
      guest_name: guestName,
      guest_phone: guestPhone,
      is_cultural: Boolean(req.body?.is_cultural),
      check_in_date: checkIn.jalali,
      check_out_date: checkOut.jalali,
      check_in_gregorian: checkIn.gregorian,
      check_out_gregorian: checkOut.gregorian,
      check_in_time: String(req.body?.check_in_time || '14:00').slice(0, 5),
      check_out_time: String(req.body?.check_out_time || '12:00').slice(0, 5),
      ...pricing,
      status: 'active',
      cancel_reason: null,
      notes: typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 1000) : null,
      invoice_id: null,
      checked_out_at: null,
      settled_at: null,
      cleaned_at: null,
      created_by: req.user.id,
      created_at: nowIso,
      updated_at: nowIso,
    };

    store.reservations.unshift(record);
    suite.status = 'occupied';
    suite.updated_at = nowIso;
    return res.status(201).json(record);
  } catch (err) {
    return next(err);
  }
});

router.get('/reservations/:id', requireRole('ADMIN', 'RECEPTION'), (req, res, next) => {
  const store = getDemoStore();
  const r = store.reservations.find((x) => x.id === req.params.id);
  if (!r) return next(new AppError('رزرو مورد نظر یافت نشد.', 404, 'NOT_FOUND'));
  return res.status(200).json({
    ...r,
    food_orders: store.foodOrders.filter((f) => f.reservation_id === r.id),
    catering_orders: store.cateringOrders.filter((c) => c.reservation_id === r.id),
    ceremonies: store.ceremonies.filter((h) => h.customer_phone === r.guest_phone && h.status !== 'cancelled'),
  });
});

router.put('/reservations/:id', requireRole('ADMIN', 'RECEPTION'), (req, res, next) => {
  try {
    const store = getDemoStore();
    const r = store.reservations.find((x) => x.id === req.params.id);
    if (!r) throw new AppError('رزرو مورد نظر یافت نشد.', 404, 'NOT_FOUND');
    if (r.status !== 'active') throw new AppError('فقط رزروهای فعال قابل ویرایش هستند.', 409, 'INVALID_STATE_TRANSITION');

    const suiteId = req.body?.suite_id !== undefined ? Number.parseInt(normalizeDigits(String(req.body.suite_id)), 10) : r.suite_id;
    const suite = store.suites.find((s) => s.id === suiteId);
    if (!suite) throw new AppError('سوئیت مورد نظر یافت نشد.', 404, 'NOT_FOUND');

    const checkIn = parseReservationDate(String(req.body?.check_in_date || r.check_in_date));
    const checkOut = parseReservationDate(String(req.body?.check_out_date || r.check_out_date));
    if (!checkIn || !checkOut) throw new AppError('تاریخ نامعتبر است.', 400, 'VALIDATION_ERROR');
    const nights = calculateNights(checkIn, checkOut);
    if (nights < 1) throw new AppError('تاریخ خروج باید بعد از ورود باشد.', 400, 'VALIDATION_ERROR');

    const overlap = store.reservations.some(
      (other) =>
        other.id !== r.id &&
        other.suite_id === suiteId &&
        (other.status === 'active' || other.status === 'checked_out') &&
        hasDateOverlap(other.check_in_gregorian, other.check_out_gregorian, checkIn.gregorian, checkOut.gregorian)
    );
    if (overlap) throw new AppError('این سوئیت در این تاریخ رزرو شده است', 409, 'CONFLICT');

    const isCultural = req.body?.is_cultural !== undefined ? Boolean(req.body.is_cultural) : r.is_cultural;
    const manualPct = req.body?.manual_discount_percent !== undefined ? Number(req.body.manual_discount_percent) : r.manual_discount_percent;
    const pricing = calculateSuiteReservationPricing({
      nights,
      freeRate: suite.base_price,
      culturalRate: suite.cultural_price,
      isCultural,
      manualDiscountPercent: manualPct,
    });

    Object.assign(r, {
      suite_id: suiteId,
      suite_name: suite.name,
      guest_name: typeof req.body?.guest_name === 'string' ? req.body.guest_name.trim() : r.guest_name,
      guest_phone: req.body?.guest_phone !== undefined ? normalizePhone(req.body.guest_phone) : r.guest_phone,
      is_cultural: isCultural,
      check_in_date: checkIn.jalali,
      check_out_date: checkOut.jalali,
      check_in_gregorian: checkIn.gregorian,
      check_out_gregorian: checkOut.gregorian,
      ...pricing,
      updated_at: new Date().toISOString(),
    });
    return res.status(200).json(r);
  } catch (err) {
    return next(err);
  }
});

router.delete('/reservations/:id', requireRole('ADMIN'), (req, res, next) => {
  const store = getDemoStore();
  const r = store.reservations.find((x) => x.id === req.params.id);
  if (!r) return next(new AppError('رزرو مورد نظر یافت نشد.', 404, 'NOT_FOUND'));
  if (r.status !== 'active') return next(new AppError('فقط رزروهای فعال قابل لغو هستند.', 409, 'INVALID_STATE_TRANSITION'));
  r.status = 'cancelled';
  r.cancel_reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : 'حذف توسط مدیر';
  r.updated_at = new Date().toISOString();
  const suite = store.suites.find((s) => s.id === r.suite_id);
  if (suite && !store.reservations.some((x) => x.suite_id === r.suite_id && (x.status === 'active' || x.status === 'checked_out'))) {
    suite.status = 'empty';
  }
  return res.status(200).json({ message: 'رزرو با موفقیت حذف/لغو شد.', reservation: r });
});

router.post('/reservations/:id/check-in', requireRole('ADMIN', 'RECEPTION'), (req, res, next) => {
  const r = getDemoStore().reservations.find((x) => x.id === req.params.id);
  if (!r) return next(new AppError('رزرو مورد نظر یافت نشد.', 404, 'NOT_FOUND'));
  if (r.status !== 'active') return next(new AppError('رزرو فعال نیست.', 409, 'INVALID_STATE_TRANSITION'));
  r.status = 'checked_out';
  r.checked_out_at = new Date().toISOString();
  r.updated_at = r.checked_out_at;
  return res.status(200).json(r);
});

router.post('/reservations/:id/check-out', requireRole('ADMIN', 'RECEPTION'), (req, res, next) => {
  const store = getDemoStore();
  const r = store.reservations.find((x) => x.id === req.params.id);
  if (!r) return next(new AppError('رزرو مورد نظر یافت نشد.', 404, 'NOT_FOUND'));
  if (r.status !== 'active' && r.status !== 'checked_out') {
    return next(new AppError('این رزرو قبلاً تسویه یا لغو شده است.', 409, 'INVALID_STATE_TRANSITION'));
  }
  const nowIso = new Date().toISOString();
  r.status = 'settled';
  r.settled_at = nowIso;
  r.checked_out_at = r.checked_out_at || nowIso;
  r.updated_at = nowIso;
  const suite = store.suites.find((s) => s.id === r.suite_id);
  if (suite) suite.status = 'cleaning';
  return res.status(200).json(r);
});

// ---------------------------------------------------------------------------
// Foods & Food Orders
// ---------------------------------------------------------------------------
router.get('/foods', requireRole('ADMIN', 'RECEPTION'), (_req, res) => {
  return res.status(200).json(getDemoStore().foods.filter((f) => f.is_active));
});

router.post('/foods', requireRole('ADMIN'), (req, res, next) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const price = Number(req.body?.price);
  if (name.length < 2 || !Number.isSafeInteger(price) || price <= 0) {
    return next(new AppError('نام یا قیمت غذا نامعتبر است.', 400, 'VALIDATION_ERROR'));
  }
  const nowIso = new Date().toISOString();
  const food = {
    id: crypto.randomUUID(),
    slug: `food-${crypto.randomBytes(4).toString('hex')}`,
    name,
    price,
    is_active: true,
    created_at: nowIso,
    updated_at: nowIso,
  };
  getDemoStore().foods.push(food);
  return res.status(201).json(food);
});

router.put('/foods/:id', requireRole('ADMIN'), (req, res, next) => {
  const food = getDemoStore().foods.find((f) => f.id === req.params.id);
  if (!food) return next(new AppError('غذا یافت نشد.', 404, 'NOT_FOUND'));
  if (typeof req.body?.name === 'string' && req.body.name.trim().length >= 2) food.name = req.body.name.trim();
  if (req.body?.price !== undefined) {
    const price = Number(req.body.price);
    if (!Number.isSafeInteger(price) || price <= 0) return next(new AppError('قیمت غذا نامعتبر است.', 400, 'VALIDATION_ERROR'));
    food.price = price;
  }
  if (req.body?.is_active !== undefined) food.is_active = Boolean(req.body.is_active);
  food.updated_at = new Date().toISOString();
  return res.status(200).json(food);
});

router.delete('/foods/:id', requireRole('ADMIN'), (req, res, next) => {
  const food = getDemoStore().foods.find((f) => f.id === req.params.id);
  if (!food) return next(new AppError('غذا یافت نشد.', 404, 'NOT_FOUND'));
  food.is_active = false;
  food.updated_at = new Date().toISOString();
  return res.status(200).json({ message: 'غذا با موفقیت غیرفعال/حذف شد.', food });
});

router.get('/food-orders', requireRole('ADMIN', 'RECEPTION'), (req, res) => {
  const store = getDemoStore();
  const reservationId = typeof req.query?.reservation_id === 'string' ? req.query.reservation_id.trim() : '';
  const items = reservationId
    ? store.foodOrders.filter((o) => o.reservation_id === reservationId)
    : store.foodOrders;
  return res.status(200).json(items);
});

router.post('/food-orders', requireRole('ADMIN', 'RECEPTION'), (req, res, next) => {
  try {
    const store = getDemoStore();
    const reservation = store.reservations.find((r) => r.id === req.body?.reservation_id);
    if (!reservation) throw new AppError('رزرو یافت نشد.', 404, 'NOT_FOUND');
    if (reservation.status !== 'active') throw new AppError('ثبت سفارش غذا فقط برای رزرو فعال مجاز است.', 409, 'INVALID_STATE_TRANSITION');
    const food = store.foods.find((f) => f.id === req.body?.food_id && f.is_active);
    if (!food) throw new AppError('غذای انتخاب‌شده یافت نشد.', 404, 'NOT_FOUND');

    const settings = getSettingsMap(store);
    const pricing = calculateOrderLinePricing({
      unitPrice: food.price,
      quantity: Number(req.body?.quantity),
      isCultural: reservation.is_cultural,
      culturalDiscountPercent: Number(settings.food_cultural_discount_percent ?? 10),
      manualDiscountPercent: Number(req.body?.manual_discount_percent || 0),
    });

    const nowIso = new Date().toISOString();
    const order = {
      id: crypto.randomUUID(),
      reservation_id: reservation.id,
      food_id: food.id,
      food_name: food.name,
      unit_price: pricing.unit_price,
      customer_name: reservation.guest_name,
      phone: reservation.guest_phone,
      quantity: pricing.quantity,
      is_cultural: reservation.is_cultural,
      base_amount: pricing.base_amount,
      cultural_discount_amount: pricing.cultural_discount_amount,
      manual_discount_percent: pricing.manual_discount_percent,
      manual_discount_amount: pricing.manual_discount_amount,
      final_amount: pricing.final_amount,
      order_date_jalali: getTodayJalali(),
      is_settled: false,
      invoice_id: null,
      created_by: req.user.id,
      created_at: nowIso,
      updated_at: nowIso,
    };
    store.foodOrders.unshift(order);
    return res.status(201).json(order);
  } catch (err) {
    return next(err);
  }
});

router.delete('/food-orders/:id', requireRole('ADMIN', 'RECEPTION'), (req, res, next) => {
  const store = getDemoStore();
  const idx = store.foodOrders.findIndex((o) => o.id === req.params.id);
  if (idx === -1) return next(new AppError('سفارش غذا یافت نشد.', 404, 'NOT_FOUND'));
  if (store.foodOrders[idx].is_settled) return next(new AppError('سفارش تسویه‌شده قابل حذف نیست.', 409, 'INVALID_STATE_TRANSITION'));
  store.foodOrders.splice(idx, 1);
  return res.status(200).json({ message: 'سفارش غذا با موفقیت حذف شد.' });
});

// ---------------------------------------------------------------------------
// Catering Items & Orders
// ---------------------------------------------------------------------------
router.get('/catering-items', requireRole('ADMIN', 'RECEPTION'), (_req, res) => {
  return res.status(200).json(getDemoStore().cateringItems.filter((i) => i.is_active));
});

router.post('/catering-items', requireRole('ADMIN'), (req, res, next) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const price = Number(req.body?.price);
  if (name.length < 2 || !Number.isSafeInteger(price) || price <= 0) {
    return next(new AppError('نام یا قیمت آیتم نامعتبر است.', 400, 'VALIDATION_ERROR'));
  }
  const nowIso = new Date().toISOString();
  const item = {
    id: crypto.randomUUID(),
    slug: `drink-${crypto.randomBytes(4).toString('hex')}`,
    name,
    price,
    is_active: true,
    created_at: nowIso,
    updated_at: nowIso,
  };
  getDemoStore().cateringItems.push(item);
  return res.status(201).json(item);
});

router.put('/catering-items/:id', requireRole('ADMIN'), (req, res, next) => {
  const item = getDemoStore().cateringItems.find((i) => i.id === req.params.id);
  if (!item) return next(new AppError('آیتم یافت نشد.', 404, 'NOT_FOUND'));
  if (typeof req.body?.name === 'string' && req.body.name.trim().length >= 2) item.name = req.body.name.trim();
  if (req.body?.price !== undefined) {
    const price = Number(req.body.price);
    if (!Number.isSafeInteger(price) || price <= 0) return next(new AppError('قیمت نامعتبر است.', 400, 'VALIDATION_ERROR'));
    item.price = price;
  }
  if (req.body?.is_active !== undefined) item.is_active = Boolean(req.body.is_active);
  item.updated_at = new Date().toISOString();
  return res.status(200).json(item);
});

router.delete('/catering-items/:id', requireRole('ADMIN'), (req, res, next) => {
  const item = getDemoStore().cateringItems.find((i) => i.id === req.params.id);
  if (!item) return next(new AppError('آیتم یافت نشد.', 404, 'NOT_FOUND'));
  item.is_active = false;
  item.updated_at = new Date().toISOString();
  return res.status(200).json({ message: 'آیتم با موفقیت غیرفعال/حذف شد.', item });
});

router.get('/catering-orders', requireRole('ADMIN', 'RECEPTION'), (req, res) => {
  const store = getDemoStore();
  const reservationId = typeof req.query?.reservation_id === 'string' ? req.query.reservation_id.trim() : '';
  const items = reservationId
    ? store.cateringOrders.filter((o) => o.reservation_id === reservationId)
    : store.cateringOrders;
  return res.status(200).json(items);
});

router.post('/catering-orders', requireRole('ADMIN', 'RECEPTION'), (req, res, next) => {
  try {
    const store = getDemoStore();
    const reservation = store.reservations.find((r) => r.id === req.body?.reservation_id);
    if (!reservation) throw new AppError('رزرو یافت نشد.', 404, 'NOT_FOUND');
    if (reservation.status !== 'active') throw new AppError('ثبت سفارش نوشیدنی فقط برای رزرو فعال مجاز است.', 409, 'INVALID_STATE_TRANSITION');
    const item = store.cateringItems.find((i) => i.id === req.body?.item_id && i.is_active);
    if (!item) throw new AppError('نوشیدنی انتخاب‌شده یافت نشد.', 404, 'NOT_FOUND');

    const settings = getSettingsMap(store);
    const pricing = calculateOrderLinePricing({
      unitPrice: item.price,
      quantity: Number(req.body?.quantity),
      isCultural: reservation.is_cultural,
      culturalDiscountPercent: Number(settings.cultural_discount_percent ?? 10),
      manualDiscountPercent: Number(req.body?.manual_discount_percent || 0),
    });

    const nowIso = new Date().toISOString();
    const order = {
      id: crypto.randomUUID(),
      reservation_id: reservation.id,
      item_id: item.id,
      item_name: item.name,
      unit_price: pricing.unit_price,
      customer_name: reservation.guest_name,
      phone: reservation.guest_phone,
      quantity: pricing.quantity,
      is_cultural: reservation.is_cultural,
      base_amount: pricing.base_amount,
      cultural_discount_amount: pricing.cultural_discount_amount,
      manual_discount_percent: pricing.manual_discount_percent,
      manual_discount_amount: pricing.manual_discount_amount,
      final_amount: pricing.final_amount,
      order_date_jalali: getTodayJalali(),
      is_settled: false,
      invoice_id: null,
      created_by: req.user.id,
      created_at: nowIso,
      updated_at: nowIso,
    };
    store.cateringOrders.unshift(order);
    return res.status(201).json(order);
  } catch (err) {
    return next(err);
  }
});

router.delete('/catering-orders/:id', requireRole('ADMIN', 'RECEPTION'), (req, res, next) => {
  const store = getDemoStore();
  const idx = store.cateringOrders.findIndex((o) => o.id === req.params.id);
  if (idx === -1) return next(new AppError('سفارش نوشیدنی یافت نشد.', 404, 'NOT_FOUND'));
  if (store.cateringOrders[idx].is_settled) return next(new AppError('سفارش تسویه‌شده قابل حذف نیست.', 409, 'INVALID_STATE_TRANSITION'));
  store.cateringOrders.splice(idx, 1);
  return res.status(200).json({ message: 'سفارش نوشیدنی با موفقیت حذف شد.' });
});

// ---------------------------------------------------------------------------
// Ceremonies
// ---------------------------------------------------------------------------
router.get('/ceremonies/reminders', requireRole('ADMIN', 'RECEPTION'), (_req, res) => {
  const now = new Date();
  const todayJalali = getTehranJalaliFromDate(now);
  const tomorrowJalali = getTehranJalaliFromDate(new Date(now.getTime() + 86400000));
  const active = getDemoStore().ceremonies.filter((c) => c.status !== 'cancelled');
  return res.status(200).json({
    today: active.filter((c) => c.event_date_jalali === todayJalali),
    tomorrow: active.filter((c) => c.event_date_jalali === tomorrowJalali),
  });
});

router.get('/ceremonies', requireRole('ADMIN', 'RECEPTION'), (req, res) => {
  let items = [...getDemoStore().ceremonies];
  if (req.query?.date !== undefined) {
    const parsed = parseReservationDate(String(req.query.date));
    if (parsed) items = items.filter((c) => c.event_date_jalali === parsed.jalali);
  }
  if (req.query?.type !== undefined) {
    try {
      const resolved = resolveCeremonyType(String(req.query.type));
      items = items.filter((c) => c.event_type === resolved.dbType);
    } catch {
      return res.status(200).json([]);
    }
  }
  return res.status(200).json(items);
});

router.post('/ceremonies', requireRole('ADMIN', 'RECEPTION'), (req, res, next) => {
  try {
    const store = getDemoStore();
    const resolvedType = resolveCeremonyType(req.body?.ceremony_type);
    const customerName = typeof req.body?.customer_name === 'string' ? req.body.customer_name.trim() : '';
    const customerPhone = normalizePhone(req.body?.customer_phone);
    if (customerName.length < 2) throw new AppError('نام مشتری نامعتبر است.', 400, 'VALIDATION_ERROR');
    if (!/^0?\d{10}$/.test(customerPhone)) throw new AppError('شماره تماس مشتری نامعتبر است.', 400, 'VALIDATION_ERROR');

    const startDate = new Date(String(req.body?.start_datetime || ''));
    if (Number.isNaN(startDate.getTime())) throw new AppError('فرمت start_datetime نامعتبر است.', 400, 'VALIDATION_ERROR');
    const durationHours = Number(req.body?.duration_hours);
    const guestsCount = Number.parseInt(String(req.body?.guests_count ?? ''), 10);
    const hasFood = Boolean(req.body?.has_food);
    const endDate = new Date(startDate.getTime() + durationHours * 3600000);

    const overlap = store.ceremonies.some(
      (c) =>
        (c.status === 'scheduled' || c.status === 'active') &&
        hasDateOverlap(
          new Date(c.start_datetime).getTime(),
          new Date(c.end_datetime).getTime(),
          startDate.getTime(),
          endDate.getTime()
        )
    );
    if (overlap) throw new AppError('سالن مراسم در این بازه زمانی رزرو شده است.', 409, 'CONFLICT');

    let foods = [];
    let foodUnitPrice = 0;
    const foodQuantity = hasFood ? Number.parseInt(String(req.body?.food_quantity ?? ''), 10) : 0;
    if (hasFood) {
      const food = store.foods.find((f) => f.id === req.body?.food_id && f.is_active);
      if (!food) throw new AppError('غذای انتخاب‌شده یافت نشد.', 404, 'NOT_FOUND');
      foodUnitPrice = food.price;
      foods = [{ food_id: food.id, name: food.name, unit_price: food.price, quantity: foodQuantity, total: food.price * foodQuantity }];
    }

    const rates = resolveCeremonyRates(getSettingsMap(store));
    const pricing = calculateCeremonyPricing({
      dbType: resolvedType.dbType,
      durationHours,
      guestsCount,
      hasFood,
      foodUnitPrice,
      foodQuantity,
      isCultural: req.body?.is_cultural !== undefined ? Boolean(req.body.is_cultural) : true,
      manualDiscountPercent: Number(req.body?.manual_discount_percent || 0),
      rates,
    });

    const nowIso = new Date().toISOString();
    const record = {
      id: crypto.randomUUID(),
      ceremony_type: CEREMONY_DB_TO_API_TYPE[resolvedType.dbType] || resolvedType.apiType,
      event_type: resolvedType.dbType,
      event_label: resolvedType.label,
      customer_name: customerName,
      customer_phone: customerPhone,
      event_date_jalali: getTehranJalaliFromDate(startDate),
      start_datetime: startDate.toISOString(),
      end_datetime: endDate.toISOString(),
      foods,
      ...pricing,
      status: 'scheduled',
      is_settled: false,
      cancel_reason: null,
      invoice_id: null,
      created_by: req.user.id,
      created_at: nowIso,
      updated_at: nowIso,
    };
    store.ceremonies.unshift(record);
    return res.status(201).json(record);
  } catch (err) {
    return next(err);
  }
});

router.get('/ceremonies/:id', requireRole('ADMIN', 'RECEPTION'), (req, res, next) => {
  const c = getDemoStore().ceremonies.find((x) => x.id === req.params.id);
  if (!c) return next(new AppError('مراسم یافت نشد.', 404, 'NOT_FOUND'));
  return res.status(200).json(c);
});

router.put('/ceremonies/:id', requireRole('ADMIN', 'RECEPTION'), (req, res, next) => {
  try {
    const store = getDemoStore();
    const c = store.ceremonies.find((x) => x.id === req.params.id);
    if (!c) throw new AppError('مراسم یافت نشد.', 404, 'NOT_FOUND');
    if (c.is_settled || c.status === 'cancelled' || c.status === 'settled') {
      throw new AppError('مراسم تسویه‌شده یا لغوشده قابل ویرایش نیست.', 409, 'INVALID_STATE_TRANSITION');
    }
    const resolvedType = resolveCeremonyType(req.body?.ceremony_type || c.event_type);
    const startDate = req.body?.start_datetime ? new Date(String(req.body.start_datetime)) : new Date(c.start_datetime);
    const durationHours = req.body?.duration_hours !== undefined ? Number(req.body.duration_hours) : c.duration_hours;
    const guestsCount = req.body?.guests_count !== undefined ? Number.parseInt(String(req.body.guests_count), 10) : c.guests_count;
    const hasFood = req.body?.has_food !== undefined ? Boolean(req.body.has_food) : c.has_food;
    const endDate = new Date(startDate.getTime() + durationHours * 3600000);

    let foods = hasFood ? c.foods : [];
    let foodUnitPrice = hasFood && foods[0] ? foods[0].unit_price : 0;
    let foodQuantity = hasFood && foods[0] ? foods[0].quantity : 0;
    if (hasFood && req.body?.food_id) {
      const food = store.foods.find((f) => f.id === req.body.food_id && f.is_active);
      if (!food) throw new AppError('غذای انتخاب‌شده یافت نشد.', 404, 'NOT_FOUND');
      foodUnitPrice = food.price;
      foodQuantity = Number.parseInt(String(req.body?.food_quantity ?? foodQuantity ?? 1), 10);
      foods = [{ food_id: food.id, name: food.name, unit_price: food.price, quantity: foodQuantity, total: food.price * foodQuantity }];
    }

    const pricing = calculateCeremonyPricing({
      dbType: resolvedType.dbType,
      durationHours,
      guestsCount,
      hasFood,
      foodUnitPrice,
      foodQuantity,
      isCultural: req.body?.is_cultural !== undefined ? Boolean(req.body.is_cultural) : c.is_cultural,
      manualDiscountPercent: req.body?.manual_discount_percent !== undefined ? Number(req.body.manual_discount_percent) : c.manual_discount_percent,
      rates: resolveCeremonyRates(getSettingsMap(store)),
    });

    Object.assign(c, {
      ceremony_type: CEREMONY_DB_TO_API_TYPE[resolvedType.dbType] || resolvedType.apiType,
      event_type: resolvedType.dbType,
      event_label: resolvedType.label,
      customer_name: typeof req.body?.customer_name === 'string' ? req.body.customer_name.trim() : c.customer_name,
      customer_phone: req.body?.customer_phone ? normalizePhone(req.body.customer_phone) : c.customer_phone,
      event_date_jalali: getTehranJalaliFromDate(startDate),
      start_datetime: startDate.toISOString(),
      end_datetime: endDate.toISOString(),
      foods,
      ...pricing,
      updated_at: new Date().toISOString(),
    });
    return res.status(200).json(c);
  } catch (err) {
    return next(err);
  }
});

router.delete('/ceremonies/:id', requireRole('ADMIN'), (req, res, next) => {
  const c = getDemoStore().ceremonies.find((x) => x.id === req.params.id);
  if (!c) return next(new AppError('مراسم یافت نشد.', 404, 'NOT_FOUND'));
  c.status = 'cancelled';
  c.cancel_reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : 'حذف توسط مدیر';
  c.updated_at = new Date().toISOString();
  return res.status(200).json({ message: 'مراسم با موفقیت حذف/لغو شد.', ceremony: c });
});

// ---------------------------------------------------------------------------
// Costs
// ---------------------------------------------------------------------------
router.get('/costs', requireRole('ADMIN', 'RECEPTION'), (req, res) => {
  let items = getDemoStore().costs.filter((c) => !c.deleted_at);
  if (req.query?.from) {
    const from = parseReservationDate(String(req.query.from));
    if (from) items = items.filter((c) => c.cost_date_gregorian >= from.gregorian);
  }
  if (req.query?.to) {
    const to = parseReservationDate(String(req.query.to));
    if (to) items = items.filter((c) => c.cost_date_gregorian <= to.gregorian);
  }
  if (req.query?.type) {
    const type = String(req.query.type).trim().toLowerCase();
    items = items.filter((c) => c.cost_type === type);
  }
  const totalAmount = items.reduce((sum, c) => sum + Number(c.amount), 0);
  return res.status(200).json({ items, count: items.length, total_amount: totalAmount });
});

router.post('/costs', requireRole('ADMIN', 'RECEPTION'), (req, res, next) => {
  const costType = typeof req.body?.cost_type === 'string' ? req.body.cost_type.trim().toLowerCase() : '';
  const amount = Number(req.body?.amount);
  const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
  const parsedDate = parseReservationDate(String(req.body?.cost_date || ''));
  if (!COST_TYPE_LABELS[costType] || !Number.isSafeInteger(amount) || amount <= 0 || !description || !parsedDate) {
    return next(new AppError('اطلاعات هزینه نامعتبر است.', 400, 'VALIDATION_ERROR'));
  }
  const nowIso = new Date().toISOString();
  const cost = {
    id: crypto.randomUUID(),
    cost_type: costType,
    cost_type_label: COST_TYPE_LABELS[costType],
    amount,
    cost_date: parsedDate.jalali,
    cost_date_gregorian: parsedDate.gregorian,
    description,
    created_by: req.user.id,
    deleted_at: null,
    created_at: nowIso,
    updated_at: nowIso,
  };
  getDemoStore().costs.unshift(cost);
  return res.status(201).json(cost);
});

router.put('/costs/:id', requireRole('ADMIN'), (req, res, next) => {
  const cost = getDemoStore().costs.find((c) => c.id === req.params.id && !c.deleted_at);
  if (!cost) return next(new AppError('هزینه یافت نشد.', 404, 'NOT_FOUND'));
  if (req.body?.cost_type && COST_TYPE_LABELS[String(req.body.cost_type).trim().toLowerCase()]) {
    cost.cost_type = String(req.body.cost_type).trim().toLowerCase();
    cost.cost_type_label = COST_TYPE_LABELS[cost.cost_type];
  }
  if (req.body?.amount !== undefined) {
    const amount = Number(req.body.amount);
    if (!Number.isSafeInteger(amount) || amount <= 0) return next(new AppError('مبلغ نامعتبر است.', 400, 'VALIDATION_ERROR'));
    cost.amount = amount;
  }
  if (typeof req.body?.description === 'string' && req.body.description.trim()) {
    cost.description = req.body.description.trim();
  }
  if (req.body?.cost_date) {
    const parsedDate = parseReservationDate(String(req.body.cost_date));
    if (!parsedDate) return next(new AppError('تاریخ نامعتبر است.', 400, 'VALIDATION_ERROR'));
    cost.cost_date = parsedDate.jalali;
    cost.cost_date_gregorian = parsedDate.gregorian;
  }
  cost.updated_at = new Date().toISOString();
  return res.status(200).json(cost);
});

router.delete('/costs/:id', requireRole('ADMIN'), (req, res, next) => {
  const cost = getDemoStore().costs.find((c) => c.id === req.params.id && !c.deleted_at);
  if (!cost) return next(new AppError('هزینه یافت نشد.', 404, 'NOT_FOUND'));
  cost.deleted_at = new Date().toISOString();
  return res.status(200).json({ message: 'هزینه با موفقیت حذف شد.' });
});

// ---------------------------------------------------------------------------
// Inventory
// ---------------------------------------------------------------------------
router.get('/inventory', requireRole('ADMIN', 'RECEPTION'), (req, res) => {
  const lowOnly = req.query?.low_stock === 'true';
  const active = getDemoStore().inventoryItems.filter((i) => i.is_active).map(formatDemoItem);
  return res.status(200).json(lowOnly ? active.filter((i) => i.is_low_stock) : active);
});

router.post('/inventory', requireRole('ADMIN'), (req, res, next) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const unit = typeof req.body?.unit === 'string' ? req.body.unit.trim() : '';
  const currentStock = Number(req.body?.current_stock ?? 0);
  const minStock = Number(req.body?.min_stock ?? 2);
  if (!name || !unit || !Number.isFinite(currentStock) || currentStock < 0 || !Number.isFinite(minStock) || minStock < 0) {
    return next(new AppError('اطلاعات کالا نامعتبر است.', 400, 'VALIDATION_ERROR'));
  }
  const nowIso = new Date().toISOString();
  const item = {
    id: crypto.randomUUID(),
    name,
    unit,
    current_stock: currentStock,
    min_stock: minStock,
    is_active: true,
    created_at: nowIso,
    updated_at: nowIso,
  };
  getDemoStore().inventoryItems.push(item);
  return res.status(201).json(formatDemoItem(item));
});

router.post('/inventory/transactions', requireRole('ADMIN', 'RECEPTION'), (req, res, next) => {
  const store = getDemoStore();
  const item = store.inventoryItems.find((i) => i.id === req.body?.item_id && i.is_active);
  if (!item) return next(new AppError('کالا یافت نشد.', 404, 'NOT_FOUND'));
  const txType = String(req.body?.transaction_type || '').trim().toLowerCase();
  const quantity = Number(req.body?.quantity);
  if ((txType !== 'in' && txType !== 'out') || !Number.isFinite(quantity) || quantity <= 0) {
    return next(new AppError('تراکنش نامعتبر است.', 400, 'VALIDATION_ERROR'));
  }
  const nextStock = txType === 'in' ? item.current_stock + quantity : item.current_stock - quantity;
  if (nextStock < 0) {
    return next(new AppError('موجودی انبار کافی نیست.', 409, 'INSUFFICIENT_STOCK'));
  }
  item.current_stock = Math.round(nextStock * 100) / 100;
  item.updated_at = new Date().toISOString();
  const tx = {
    id: crypto.randomUUID(),
    item_id: item.id,
    item_name: item.name,
    unit: item.unit,
    transaction_type: txType,
    quantity,
    tx_date_jalali: getTodayJalali(),
    description: typeof req.body?.description === 'string' ? req.body.description.trim() : null,
    created_by: req.user.id,
    created_at: item.updated_at,
  };
  store.inventoryTransactions.unshift(tx);
  return res.status(201).json({ transaction: tx, item: formatDemoItem(item) });
});

router.get('/inventory/:id/transactions', requireRole('ADMIN', 'RECEPTION'), (req, res, next) => {
  const store = getDemoStore();
  const item = store.inventoryItems.find((i) => i.id === req.params.id);
  if (!item) return next(new AppError('کالا یافت نشد.', 404, 'NOT_FOUND'));
  return res.status(200).json(store.inventoryTransactions.filter((t) => t.item_id === item.id));
});

router.put('/inventory/:id', requireRole('ADMIN'), (req, res, next) => {
  const item = getDemoStore().inventoryItems.find((i) => i.id === req.params.id);
  if (!item) return next(new AppError('کالا یافت نشد.', 404, 'NOT_FOUND'));
  if (typeof req.body?.name === 'string' && req.body.name.trim()) item.name = req.body.name.trim();
  if (typeof req.body?.unit === 'string' && req.body.unit.trim()) item.unit = req.body.unit.trim();
  if (req.body?.current_stock !== undefined) item.current_stock = Number(req.body.current_stock);
  if (req.body?.min_stock !== undefined) item.min_stock = Number(req.body.min_stock);
  if (req.body?.is_active !== undefined) item.is_active = Boolean(req.body.is_active);
  item.updated_at = new Date().toISOString();
  return res.status(200).json(formatDemoItem(item));
});

router.delete('/inventory/:id', requireRole('ADMIN'), (req, res, next) => {
  const item = getDemoStore().inventoryItems.find((i) => i.id === req.params.id);
  if (!item) return next(new AppError('کالا یافت نشد.', 404, 'NOT_FOUND'));
  item.is_active = false;
  item.updated_at = new Date().toISOString();
  return res.status(200).json({ message: 'کالا با موفقیت غیرفعال/حذف شد.', item: formatDemoItem(item) });
});

// ---------------------------------------------------------------------------
// Invoices
// ---------------------------------------------------------------------------
router.get('/invoices/search', requireRole('ADMIN', 'RECEPTION'), (req, res, next) => {
  const q = typeof req.query?.q === 'string' ? req.query.q.trim() : '';
  if (!q) return next(new AppError('عبارت جستجو (q) الزامی است.', 400, 'VALIDATION_ERROR'));
  const store = getDemoStore();
  const qLower = q.toLowerCase();
  const qDigits = normalizeDigits(q).replace(/\D/g, '');
  const matched = new Map();

  const collect = (name, phone) => {
    const p = normalizePhone(phone || '');
    const n = String(name || '').trim();
    const hit = n.toLowerCase().includes(qLower) || (qDigits && p.includes(qDigits));
    if (hit) {
      const key = p ? `p:${p}` : `n:${n.toLowerCase()}`;
      if (!matched.has(key)) matched.set(key, { name: n, phone: p });
    }
  };

  store.reservations.filter((r) => (r.status === 'active' || r.status === 'checked_out') && !r.invoice_id).forEach((r) => collect(r.guest_name, r.guest_phone));
  store.foodOrders.filter((f) => !f.is_settled).forEach((f) => collect(f.customer_name, f.phone));
  store.cateringOrders.filter((c) => !c.is_settled).forEach((c) => collect(c.customer_name, c.phone));
  store.ceremonies.filter((h) => !h.is_settled && h.status !== 'cancelled').forEach((h) => collect(h.customer_name, h.customer_phone));

  const results = [];
  for (const [key, entry] of matched.entries()) {
    const s = buildCustomerInvoiceSummary(store, entry.name, entry.phone);
    results.push({
      customer_key: key,
      customer_name: s.customer_name,
      customer_phone: s.customer_phone,
      counts: s.counts,
      is_cultural: s.is_cultural,
      base_amount: s.base_amount,
      cultural_discount_amount: s.cultural_discount_amount,
      manual_discount_amount: s.manual_discount_amount,
      discount_amount: s.discount_amount,
      final_amount: s.final_amount,
      items: s.items,
    });
  }
  return res.status(200).json(results);
});

router.post('/invoices/preview', requireRole('ADMIN', 'RECEPTION'), (req, res, next) => {
  const s = buildCustomerInvoiceSummary(
    getDemoStore(),
    req.body?.customer_name,
    req.body?.customer_phone
  );
  if (s.items.length === 0) {
    return next(new AppError('هیچ سابقه فعالی برای این مشتری یافت نشد.', 404, 'NOT_FOUND'));
  }
  return res.status(200).json({
    customer_name: s.customer_name,
    customer_phone: s.customer_phone,
    is_cultural: s.is_cultural,
    base_amount: s.base_amount,
    cultural_discount_amount: s.cultural_discount_amount,
    manual_discount_amount: s.manual_discount_amount,
    discount_amount: s.discount_amount,
    final_amount: s.final_amount,
    items: s.items,
    counts: s.counts,
  });
});

router.post('/invoices/settle', requireRole('ADMIN', 'RECEPTION'), (req, res, next) => {
  const method = String(req.body?.payment_method || '').trim().toLowerCase();
  if (!VALID_PAYMENT_METHODS.has(method)) {
    return next(new AppError('روش پرداخت نامعتبر است.', 400, 'VALIDATION_ERROR'));
  }
  const store = getDemoStore();
  const s = buildCustomerInvoiceSummary(store, req.body?.customer_name, req.body?.customer_phone);
  if (s.items.length === 0) {
    return next(new AppError('سابقه‌ای برای تسویه یافت نشد.', 404, 'NOT_FOUND'));
  }

  const nowIso = new Date().toISOString();
  const todayJalali = getTodayJalali();
  const invoiceId = crypto.randomUUID();
  const invoiceNumber = `DEMO-${todayJalali.replaceAll('/', '')}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

  const invoice = {
    id: invoiceId,
    invoice_number: invoiceNumber,
    customer_name: s.customer_name,
    customer_phone: s.customer_phone,
    base_amount: s.base_amount,
    discount_amount: s.discount_amount,
    final_amount: s.final_amount,
    payment_method: method,
    payment_reference: typeof req.body?.payment_reference === 'string' ? req.body.payment_reference.trim() : null,
    payment_date: todayJalali,
    paid_at: nowIso,
    deleted_at: null,
    created_at: nowIso,
  };
  store.invoices.unshift(invoice);

  const suitesMoved = [];
  for (const r of s.reservations) {
    r.status = 'settled';
    r.settled_at = nowIso;
    r.invoice_id = invoiceId;
    const suite = store.suites.find((x) => x.id === r.suite_id);
    if (suite) {
      suite.status = 'cleaning';
      suitesMoved.push(suite.id);
    }
  }
  for (const f of s.food_orders) {
    f.is_settled = true;
    f.invoice_id = invoiceId;
  }
  for (const c of s.catering_orders) {
    c.is_settled = true;
    c.invoice_id = invoiceId;
  }
  for (const h of s.ceremonies) {
    h.is_settled = true;
    h.status = 'settled';
    h.invoice_id = invoiceId;
  }

  return res.status(201).json({
    invoice_id: invoiceId,
    invoice_number: invoiceNumber,
    final_amount: invoice.final_amount,
    payment_method: method,
    suites_moved_to_cleaning: [...new Set(suitesMoved)],
  });
});

router.get('/invoices/paid', requireRole('ADMIN', 'RECEPTION'), (req, res) => {
  let items = getDemoStore().invoices.filter((i) => !i.deleted_at);
  if (req.query?.from) {
    const from = parseReservationDate(String(req.query.from));
    if (from) items = items.filter((i) => i.payment_date >= from.jalali);
  }
  if (req.query?.to) {
    const to = parseReservationDate(String(req.query.to));
    if (to) items = items.filter((i) => i.payment_date <= to.jalali);
  }
  return res.status(200).json(items);
});

// ---------------------------------------------------------------------------
// Reports
// ---------------------------------------------------------------------------
router.get('/reports/daily', requireRole('ADMIN', 'RECEPTION'), (req, res) => {
  const store = getDemoStore();
  const parsed = parseReservationDate(String(req.query?.date || getTodayJalali())) || parseReservationDate(getTodayJalali());
  const settledInvoices = store.invoices.filter((i) => !i.deleted_at && i.payment_date === parsed.jalali);
  const revenue = settledInvoices.reduce((s, i) => s + Number(i.final_amount), 0);
  const costs = store.costs
    .filter((c) => !c.deleted_at && c.cost_date === parsed.jalali)
    .reduce((s, c) => s + Number(c.amount), 0);
  const activeReservationsList = store.reservations.filter(
    (r) =>
      (r.status === 'active' || r.status === 'checked_out') &&
      r.check_in_gregorian <= parsed.gregorian &&
      parsed.gregorian < r.check_out_gregorian
  );

  const response = {
    date: parsed.jalali,
    revenue,
    costs,
    settled_count: settledInvoices.length,
    active_reservations: activeReservationsList.length,
    settled_invoices: settledInvoices,
    active_reservations_list: activeReservationsList,
  };
  if (req.user.role === 'ADMIN') {
    response.net_profit = revenue - costs;
  }
  return res.status(200).json(response);
});

router.get('/reports/monthly', requireRole('ADMIN'), (req, res, next) => {
  const from = parseReservationDate(String(req.query?.from || ''));
  const to = parseReservationDate(String(req.query?.to || ''));
  if (!from || !to) {
    return next(new AppError('پارامترهای from و to الزامی و معتبر هستند.', 400, 'VALIDATION_ERROR'));
  }
  const store = getDemoStore();
  const invoices = store.invoices.filter((i) => !i.deleted_at && i.payment_date >= from.jalali && i.payment_date <= to.jalali);
  const costs = store.costs.filter((c) => !c.deleted_at && c.cost_date >= from.jalali && c.cost_date <= to.jalali);

  const dailyMap = new Map();
  for (const inv of invoices) {
    const entry = dailyMap.get(inv.payment_date) || { date: inv.payment_date, revenue: 0, costs: 0, net_profit: 0, settled_count: 0 };
    entry.revenue += Number(inv.final_amount);
    entry.settled_count += 1;
    entry.net_profit = entry.revenue - entry.costs;
    dailyMap.set(inv.payment_date, entry);
  }
  for (const c of costs) {
    const entry = dailyMap.get(c.cost_date) || { date: c.cost_date, revenue: 0, costs: 0, net_profit: 0, settled_count: 0 };
    entry.costs += Number(c.amount);
    entry.net_profit = entry.revenue - entry.costs;
    dailyMap.set(c.cost_date, entry);
  }
  const totalRevenue = invoices.reduce((s, i) => s + Number(i.final_amount), 0);
  const totalCosts = costs.reduce((s, c) => s + Number(c.amount), 0);

  return res.status(200).json({
    from: from.jalali,
    to: to.jalali,
    total_revenue: totalRevenue,
    total_costs: totalCosts,
    net_profit: totalRevenue - totalCosts,
    settled_count: invoices.length,
    daily_breakdown: [...dailyMap.values()].sort((a, b) => a.date.localeCompare(b.date)),
  });
});

router.delete('/reports/daily/:date', requireRole('ADMIN'), (req, res, next) => {
  const parsed = parseReservationDate(req.params.date);
  if (!parsed) return next(new AppError('تاریخ نامعتبر است.', 400, 'VALIDATION_ERROR'));
  const store = getDemoStore();
  const invoiceTargets = store.invoices.filter((i) => !i.deleted_at && i.payment_date === parsed.jalali);
  const costTargets = store.costs.filter((c) => !c.deleted_at && c.cost_date === parsed.jalali);
  const nowIso = new Date().toISOString();
  invoiceTargets.forEach((i) => {
    i.deleted_at = nowIso;
  });
  costTargets.forEach((c) => {
    c.deleted_at = nowIso;
  });
  return res.status(200).json({
    date: parsed.jalali,
    archived_removed_count: invoiceTargets.length,
    archived_removed_costs_count: costTargets.length,
    net_profit: 0,
    message: 'گزارش و سود خالص روز مورد نظر با موفقیت صفر شد.',
  });
});

router.delete('/reports/all', requireRole('ADMIN'), (req, res, next) => {
  if (req.body?.confirm !== true) {
    return next(new AppError('ارسال { "confirm": true } الزامی است.', 400, 'CONFIRMATION_REQUIRED'));
  }
  const targets = getDemoStore().invoices.filter((i) => !i.deleted_at);
  const nowIso = new Date().toISOString();
  targets.forEach((i) => {
    i.deleted_at = nowIso;
  });
  return res.status(200).json({
    archived_removed_count: targets.length,
    message: 'کل تاریخچه گزارش‌ها با موفقیت حذف نرم شد.',
  });
});

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------
router.get('/settings', requireRole('ADMIN', 'RECEPTION'), (req, res) => {
  const store = getDemoStore();
  if (req.query?.format === 'array') {
    return res.status(200).json(
      store.settings.map(({ key, value, updated_at }) => ({ key, value, updated_at }))
    );
  }
  return res.status(200).json(getSettingsMap(store));
});

router.get('/settings/:key', requireRole('ADMIN', 'RECEPTION'), (req, res, next) => {
  try {
    const key = validateSettingKey(req.params.key);
    const setting = getDemoStore().settings.find((s) => s.key === key);
    if (!setting) throw new AppError(`تنظیم با کلید "${key}" یافت نشد.`, 404, 'NOT_FOUND');
    return res.status(200).json(setting);
  } catch (err) {
    return next(err);
  }
});

router.put('/settings', requireRole('ADMIN'), (req, res, next) => {
  try {
    const entries = validateBulkSettingsPayload(req.body?.settings);
    const store = getDemoStore();
    const nowIso = new Date().toISOString();
    const result = {};

    for (const entry of entries) {
      const existing = store.settings.find((s) => s.key === entry.key);
      if (existing) {
        existing.value = entry.rawValue;
        existing.version += 1;
        existing.updated_at = nowIso;
      } else {
        store.settings.push({
          key: entry.key,
          value: entry.rawValue,
          description: null,
          version: 1,
          updated_at: nowIso,
        });
      }
      result[entry.key] = entry.rawValue;
    }
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
});

router.put('/settings/:key', requireRole('ADMIN'), (req, res, next) => {
  try {
    const key = validateSettingKey(req.params.key);
    if (!req.body || !Object.prototype.hasOwnProperty.call(req.body, 'value')) {
      throw new AppError('ارسال فیلد value الزامی است.', 400, 'VALIDATION_ERROR');
    }
    classifySettingValue(key, req.body.value);
    const store = getDemoStore();
    const nowIso = new Date().toISOString();
    let setting = store.settings.find((s) => s.key === key);
    if (setting) {
      setting.value = req.body.value;
      setting.version += 1;
      setting.updated_at = nowIso;
    } else {
      setting = { key, value: req.body.value, description: null, version: 1, updated_at: nowIso };
      store.settings.push(setting);
    }
    return res.status(200).json(setting);
  } catch (err) {
    return next(err);
  }
});

export default router;
