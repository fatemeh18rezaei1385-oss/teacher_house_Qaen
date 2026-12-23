import { query } from '../db.js';
import { AppError } from '../middleware/errorHandler.js';
import { normalizeDigits, normalizePhone } from '../utils/normalizeDigits.js';

export const PAYMENT_METHOD_API_TO_DB = Object.freeze({
  cash: 'cash',
  card: 'card_to_card',
  card_to_card: 'card_to_card',
  cheque: 'cheque',
  online_demo: 'gateway_demo',
  gateway_demo: 'gateway_demo',
});

export const PAYMENT_METHOD_DB_TO_API = Object.freeze({
  cash: 'cash',
  card_to_card: 'card',
  cheque: 'cheque',
  gateway_demo: 'online_demo',
});

export function resolvePaymentMethod(rawMethod) {
  if (typeof rawMethod !== 'string') {
    throw new AppError(
      'روش پرداخت نامعتبر است. مقادیر مجاز: cash، card، cheque، online_demo',
      400,
      'VALIDATION_ERROR'
    );
  }
  const key = rawMethod.trim().toLowerCase();
  const dbValue = PAYMENT_METHOD_API_TO_DB[key];
  if (!dbValue) {
    throw new AppError(
      'روش پرداخت نامعتبر است. مقادیر مجاز: cash، card، cheque، online_demo',
      400,
      'VALIDATION_ERROR'
    );
  }
  return {
    dbValue,
    apiValue: PAYMENT_METHOD_DB_TO_API[dbValue],
  };
}

/**
 * ساخت شرط SQL پارامتری برای یافتن رکوردهای یک مشتری با نام یا شماره تماس.
 */
function buildCustomerFilter({ customerName, customerPhone, tableAlias = '' }) {
  const prefix = tableAlias ? `${tableAlias}.` : '';
  const conditions = [];
  const params = [];

  if (customerPhone) {
    params.push(customerPhone);
    conditions.push(`${prefix}phone = $${params.length}`);
  } else if (customerName) {
    params.push(customerName.toLowerCase());
    conditions.push(`LOWER(TRIM(${prefix}customer_name)) = $${params.length}`);
  }

  return {
    clause: conditions.join(' AND '),
    params,
  };
}

/**
 * محاسبه جمع پایه، تخفیف‌ها و مبلغ نهایی یک مجموعه اقلام (بدون تخفیف دوبل).
 */
export function buildInvoiceSummary({ reservations, foodOrders, cateringOrders, ceremonies }) {
  const items = [];
  let baseAmount = 0;
  let culturalDiscountAmount = 0;
  let manualDiscountAmount = 0;
  let isCultural = false;

  for (const r of reservations) {
    const base = Number(r.base_price);
    const cultDisc = Number(r.cultural_discount);
    const manDisc = Number(r.manual_discount_amount);
    const total = Number(r.total_price);
    if (r.is_cultural) isCultural = true;

    baseAmount += base;
    culturalDiscountAmount += cultDisc;
    manualDiscountAmount += manDisc;

    items.push({
      kind: 'suite',
      source_id: r.id,
      suite_id: r.suite_id,
      description: `اقامت ${r.suite_name || `سوئیت ${r.suite_id}`} (${r.check_in_jalali} تا ${r.check_out_jalali})`,
      sub_description: r.is_cultural ? 'تعرفه فرهنگی' : 'تعرفه آزاد',
      quantity_label: `${r.nights} شب`,
      unit_price: Number(r.unit_free_rate_snapshot),
      discount_amount: cultDisc + manDisc,
      total_price: total,
    });
  }

  for (const f of foodOrders) {
    const base = Number(f.base_price);
    const cultDisc = Number(f.cultural_discount);
    const manDisc = Number(f.manual_discount_amount);
    const total = Number(f.total_price);
    if (f.is_cultural) isCultural = true;

    baseAmount += base;
    culturalDiscountAmount += cultDisc;
    manualDiscountAmount += manDisc;

    items.push({
      kind: 'food',
      source_id: f.id,
      description: `غذای ${f.food_name_snapshot}`,
      sub_description: f.is_cultural ? 'با تخفیف فرهنگی ۱۰٪' : null,
      quantity_label: `${f.quantity} پرس`,
      unit_price: Number(f.unit_price_snapshot),
      discount_amount: cultDisc + manDisc,
      total_price: total,
    });
  }

  for (const c of cateringOrders) {
    const base = Number(c.base_price);
    const cultDisc = Number(c.cultural_discount);
    const manDisc = Number(c.manual_discount_amount);
    const total = Number(c.total_price);
    if (c.is_cultural) isCultural = true;

    baseAmount += base;
    culturalDiscountAmount += cultDisc;
    manualDiscountAmount += manDisc;

    items.push({
      kind: 'catering',
      source_id: c.id,
      description: `پذیرایی / ${c.item_name_snapshot}`,
      sub_description: c.is_cultural ? 'با تخفیف فرهنگی ۱۰٪' : null,
      quantity_label: `${c.quantity} عدد`,
      unit_price: Number(c.unit_price_snapshot),
      discount_amount: cultDisc + manDisc,
      total_price: total,
    });
  }

  for (const h of ceremonies) {
    const base = Number(h.base_price);
    const cultDisc = Number(h.cultural_discount);
    const manDisc = Number(h.manual_discount_amount);
    const total = Number(h.total_price);
    if (h.is_cultural) isCultural = true;

    baseAmount += base;
    culturalDiscountAmount += cultDisc;
    manualDiscountAmount += manDisc;

    items.push({
      kind: 'ceremony',
      source_id: h.id,
      description: `${h.event_label} (${h.event_date_jalali})`,
      sub_description: h.has_food ? 'با غذا (نرخ ساعتی صفر)' : 'بدون غذا',
      quantity_label: `${Number(h.duration_hours)} ساعت / ${h.guests_count} نفر`,
      unit_price: base,
      discount_amount: cultDisc + manDisc,
      total_price: total,
    });
  }

  const totalDiscount = culturalDiscountAmount + manualDiscountAmount;
  const finalAmount = Math.max(baseAmount - totalDiscount, 0);

  return {
    is_cultural: isCultural,
    base_amount: baseAmount,
    cultural_discount_amount: culturalDiscountAmount,
    manual_discount_amount: manualDiscountAmount,
    discount_amount: totalDiscount,
    final_amount: finalAmount,
    items,
  };
}

/**
 * بازیابی تمام سوابق باز/تسویه‌نشده یک مشتری (در صورت ارسال client، همراه با قفل FOR UPDATE).
 */
export async function fetchOpenCustomerRecords({
  client = null,
  customerName = '',
  customerPhone = '',
  lockForUpdate = false,
}) {
  const exec = client ? client.query.bind(client) : query;
  const normalizedName = typeof customerName === 'string' ? customerName.trim() : '';
  const normalizedPhone = normalizePhone(customerPhone);

  if (!normalizedName && !normalizedPhone) {
    throw new AppError(
      'ارسال نام مشتری (customer_name) یا شماره تماس (customer_phone) الزامی است.',
      400,
      'VALIDATION_ERROR'
    );
  }

  const lockSql = lockForUpdate ? 'FOR UPDATE OF r' : '';
  const simpleLock = lockForUpdate ? 'FOR UPDATE' : '';

  const resFilter = buildCustomerFilter({
    customerName: normalizedName,
    customerPhone: normalizedPhone,
    tableAlias: 'r',
  });
  const plainFilter = buildCustomerFilter({
    customerName: normalizedName,
    customerPhone: normalizedPhone,
  });

  const [reservationsRes, foodOrdersRes, cateringOrdersRes, ceremoniesRes] = await Promise.all([
    exec(
      `SELECT r.*, s.name AS suite_name
       FROM reservations r
       LEFT JOIN suites s ON s.id = r.suite_id
       WHERE ${resFilter.clause}
         AND r.status IN ('active', 'checked_out')
         AND r.invoice_id IS NULL
       ORDER BY r.check_in_gregorian ASC
       ${lockSql}`,
      resFilter.params
    ),
    exec(
      `SELECT * FROM food_orders
       WHERE ${plainFilter.clause}
         AND is_settled = FALSE
       ORDER BY created_at ASC
       ${simpleLock}`,
      plainFilter.params
    ),
    exec(
      `SELECT * FROM catering_orders
       WHERE ${plainFilter.clause}
         AND is_settled = FALSE
       ORDER BY created_at ASC
       ${simpleLock}`,
      plainFilter.params
    ),
    exec(
      `SELECT * FROM ceremonies
       WHERE ${plainFilter.clause}
         AND is_settled = FALSE
         AND status <> 'cancelled'
       ORDER BY start_at ASC
       ${simpleLock}`,
      plainFilter.params
    ),
  ]);

  const reservations = reservationsRes.rows;
  const foodOrders = foodOrdersRes.rows;
  const cateringOrders = cateringOrdersRes.rows;
  const ceremonies = ceremoniesRes.rows;

  const resolvedName =
    normalizedName ||
    reservations[0]?.customer_name ||
    foodOrders[0]?.customer_name ||
    cateringOrders[0]?.customer_name ||
    ceremonies[0]?.customer_name ||
    '';

  const resolvedPhone =
    normalizedPhone ||
    reservations[0]?.phone ||
    foodOrders[0]?.phone ||
    cateringOrders[0]?.phone ||
    ceremonies[0]?.phone ||
    null;

  const summary = buildInvoiceSummary({
    reservations,
    foodOrders,
    cateringOrders,
    ceremonies,
  });

  return {
    customer_name: resolvedName,
    customer_phone: resolvedPhone,
    reservations,
    food_orders: foodOrders,
    catering_orders: cateringOrders,
    ceremonies,
    ...summary,
  };
}

/**
 * جستجوی مشتریان دارای حساب باز بر اساس نام یا شماره تماس.
 */
export async function searchOpenCustomers(rawQuery) {
  const trimmed = typeof rawQuery === 'string' ? rawQuery.trim() : '';
  if (trimmed.length === 0) {
    throw new AppError('عبارت جستجو (q) الزامی است.', 400, 'VALIDATION_ERROR');
  }

  const namePattern = `%${trimmed}%`;
  const phoneDigits = normalizeDigits(trimmed).replace(/\D/g, '');
  const phonePattern = phoneDigits.length > 0 ? `%${phoneDigits}%` : null;

  const whereSearch = phonePattern
    ? `(customer_name ILIKE $1 OR phone LIKE $2)`
    : `customer_name ILIKE $1`;
  const whereResSearch = phonePattern
    ? `(r.customer_name ILIKE $1 OR r.phone LIKE $2)`
    : `r.customer_name ILIKE $1`;
  const searchParams = phonePattern ? [namePattern, phonePattern] : [namePattern];

  const [reservationsRes, foodOrdersRes, cateringOrdersRes, ceremoniesRes] = await Promise.all([
    query(
      `SELECT r.*, s.name AS suite_name
       FROM reservations r
       LEFT JOIN suites s ON s.id = r.suite_id
       WHERE ${whereResSearch}
         AND r.status IN ('active', 'checked_out')
         AND r.invoice_id IS NULL
       ORDER BY r.check_in_gregorian ASC`,
      searchParams
    ),
    query(
      `SELECT * FROM food_orders
       WHERE ${whereSearch}
         AND is_settled = FALSE
       ORDER BY created_at ASC`,
      searchParams
    ),
    query(
      `SELECT * FROM catering_orders
       WHERE ${whereSearch}
         AND is_settled = FALSE
       ORDER BY created_at ASC`,
      searchParams
    ),
    query(
      `SELECT * FROM ceremonies
       WHERE ${whereSearch}
         AND is_settled = FALSE
         AND status <> 'cancelled'
       ORDER BY start_at ASC`,
      searchParams
    ),
  ]);

  const groups = new Map();

  function getOrCreateGroup(row) {
    const key = row.phone ? `p:${row.phone}` : `n:${row.customer_name.trim().toLowerCase()}`;
    if (!groups.has(key)) {
      groups.set(key, {
        customer_key: key,
        customer_name: row.customer_name,
        customer_phone: row.phone || null,
        reservations: [],
        food_orders: [],
        catering_orders: [],
        ceremonies: [],
      });
    }
    return groups.get(key);
  }

  for (const r of reservationsRes.rows) getOrCreateGroup(r).reservations.push(r);
  for (const f of foodOrdersRes.rows) getOrCreateGroup(f).food_orders.push(f);
  for (const c of cateringOrdersRes.rows) getOrCreateGroup(c).catering_orders.push(c);
  for (const h of ceremoniesRes.rows) getOrCreateGroup(h).ceremonies.push(h);

  const results = [];
  for (const group of groups.values()) {
    const summary = buildInvoiceSummary({
      reservations: group.reservations,
      foodOrders: group.food_orders,
      cateringOrders: group.catering_orders,
      ceremonies: group.ceremonies,
    });
    results.push({
      customer_key: group.customer_key,
      customer_name: group.customer_name,
      customer_phone: group.customer_phone,
      counts: {
        reservations: group.reservations.length,
        food_orders: group.food_orders.length,
        catering_orders: group.catering_orders.length,
        ceremonies: group.ceremonies.length,
      },
      ...summary,
    });
  }

  return results;
}
