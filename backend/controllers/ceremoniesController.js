import { query, withTransaction } from '../db.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  CEREMONY_DB_TO_API_TYPE,
  calculateCeremonyPricing,
  resolveCeremonyRates,
  resolveCeremonyType,
} from '../services/ceremonyPricingService.js';
import { getAllSettings } from '../services/settingsService.js';
import { recordAuditLog } from '../utils/audit.js';
import { parseReservationDate } from '../utils/jalaliDate.js';
import { normalizeDigits, normalizePhone } from '../utils/normalizeDigits.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PHONE_REGEX = /^0?\d{10}$/;
const OVERLAP_MESSAGE = 'سالن مراسم در این بازه زمانی رزرو شده است.';

function parseUuid(rawId, label = 'شناسه مراسم') {
  if (typeof rawId !== 'string' || !UUID_REGEX.test(rawId.trim())) {
    throw new AppError(`${label} نامعتبر است.`, 400, 'VALIDATION_ERROR');
  }
  return rawId.trim();
}

function parsePositiveInt(rawValue, label) {
  if (typeof rawValue === 'boolean' || rawValue === null || rawValue === undefined || rawValue === '') {
    throw new AppError(`${label} باید عدد صحیح مثبت باشد.`, 400, 'VALIDATION_ERROR');
  }
  const normalized = typeof rawValue === 'number' ? String(rawValue) : normalizeDigits(rawValue).trim();
  if (!/^\d+$/.test(normalized)) {
    throw new AppError(`${label} باید عدد صحیح مثبت باشد.`, 400, 'VALIDATION_ERROR');
  }
  const num = Number.parseInt(normalized, 10);
  if (!Number.isSafeInteger(num) || num < 1) {
    throw new AppError(`${label} باید عدد صحیح مثبت باشد.`, 400, 'VALIDATION_ERROR');
  }
  return num;
}

function parsePositiveNumber(rawValue, label) {
  if (typeof rawValue === 'boolean' || rawValue === null || rawValue === undefined || rawValue === '') {
    throw new AppError(`${label} باید عدد مثبت باشد.`, 400, 'VALIDATION_ERROR');
  }
  const normalized = typeof rawValue === 'number' ? String(rawValue) : normalizeDigits(rawValue).trim();
  const num = Number(normalized);
  if (!Number.isFinite(num) || num <= 0) {
    throw new AppError(`${label} باید عدد مثبت باشد.`, 400, 'VALIDATION_ERROR');
  }
  return num;
}

function parseManualDiscountPercent(rawValue, fallback = 0) {
  if (rawValue === undefined || rawValue === null || rawValue === '') {
    return fallback;
  }
  if (typeof rawValue === 'boolean') {
    throw new AppError('درصد تخفیف دستی نامعتبر است.', 400, 'VALIDATION_ERROR');
  }
  const normalized = typeof rawValue === 'number' ? String(rawValue) : normalizeDigits(rawValue).trim();
  const num = Number(normalized);
  if (!Number.isFinite(num) || num < 0 || num > 100) {
    throw new AppError('درصد تخفیف دستی باید عددی بین ۰ تا ۱۰۰ باشد.', 400, 'VALIDATION_ERROR');
  }
  return num;
}

function parseStartDateTime(rawDateTime) {
  if (typeof rawDateTime !== 'string' || rawDateTime.trim().length === 0) {
    throw new AppError('زمان شروع مراسم (start_datetime) الزامی است.', 400, 'VALIDATION_ERROR');
  }
  const date = new Date(rawDateTime.trim());
  if (Number.isNaN(date.getTime())) {
    throw new AppError('فرمت start_datetime نامعتبر است (از ISO 8601 استفاده کنید).', 400, 'VALIDATION_ERROR');
  }
  return date;
}

function getTehranJalaliFromDate(dateObj) {
  const tehranIso = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tehran',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(dateObj);
  const parsed = parseReservationDate(tehranIso);
  if (!parsed) {
    throw new AppError('تبدیل تاریخ مراسم به شمسی ناموفق بود.', 500, 'INTERNAL_SERVER_ERROR');
  }
  return parsed.jalali;
}

function formatCeremony(row) {
  const foods = Array.isArray(row.foods_json) ? row.foods_json : [];
  return {
    id: row.id,
    ceremony_type: CEREMONY_DB_TO_API_TYPE[row.event_type] || row.event_type,
    event_type: row.event_type,
    event_label: row.event_label,
    customer_name: row.customer_name,
    customer_phone: row.phone,
    event_date_jalali: row.event_date_jalali,
    start_datetime: row.start_at,
    end_datetime: row.end_at,
    duration_hours: Number(row.duration_hours),
    guests_count: Number(row.guests_count),
    has_food: Boolean(row.has_food),
    foods,
    is_cultural: Boolean(row.is_cultural),
    hourly_rate: Number(row.hourly_rate_snapshot),
    hourly_cost: Number(row.hourly_cost),
    per_person_reception: Number(row.catering_rate_snapshot),
    reception_amount: Number(row.catering_cost),
    food_amount: Number(row.food_cost),
    base_amount: Number(row.base_price),
    cultural_discount_amount: Number(row.cultural_discount),
    manual_discount_percent: Number(row.manual_discount_percent),
    manual_discount_amount: Number(row.manual_discount_amount),
    final_amount: Number(row.total_price),
    status: row.status,
    is_settled: Boolean(row.is_settled),
    cancel_reason: row.cancel_reason || null,
    invoice_id: row.invoice_id || null,
    created_by: row.created_by || null,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function mapCeremonyConstraintError(err) {
  if (err?.code === '23P01') {
    return new AppError(OVERLAP_MESSAGE, 409, 'CONFLICT');
  }
  return err;
}

/**
 * GET /api/ceremonies?date=...&type=...
 * لیست مراسم‌ها با فیلتر اختیاری تاریخ شمسی/میلادی و نوع مراسم
 */
export async function listCeremonies(req, res, next) {
  try {
    const conditions = [];
    const params = [];

    if (req.query?.date !== undefined) {
      const parsedDate = parseReservationDate(req.query.date);
      if (!parsedDate) {
        throw new AppError(
          'فرمت date نامعتبر است. از YYYY/MM/DD (شمسی) یا YYYY-MM-DD (میلادی) استفاده کنید.',
          400,
          'VALIDATION_ERROR'
        );
      }
      params.push(parsedDate.jalali);
      conditions.push(`event_date_jalali = $${params.length}`);
    }

    if (req.query?.type !== undefined) {
      const resolved = resolveCeremonyType(req.query.type);
      params.push(resolved.dbType);
      conditions.push(`event_type = $${params.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const { rows } = await query(
      `SELECT * FROM ceremonies ${whereClause} ORDER BY start_at DESC`,
      params
    );

    return res.status(200).json(rows.map(formatCeremony));
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/ceremonies/reminders
 * یادآوری مراسم‌های امروز و فردا (در منطقه زمانی Asia/Tehran)
 */
export async function getCeremonyReminders(_req, res, next) {
  try {
    const now = new Date();
    const tomorrowDate = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const todayJalali = getTehranJalaliFromDate(now);
    const tomorrowJalali = getTehranJalaliFromDate(tomorrowDate);

    const { rows } = await query(
      `SELECT * FROM ceremonies
       WHERE event_date_jalali IN ($1, $2)
         AND status <> 'cancelled'
       ORDER BY start_at ASC`,
      [todayJalali, tomorrowJalali]
    );

    const formatted = rows.map(formatCeremony);
    return res.status(200).json({
      today: formatted.filter((c) => c.event_date_jalali === todayJalali),
      tomorrow: formatted.filter((c) => c.event_date_jalali === tomorrowJalali),
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/ceremonies
 * ثبت مراسم جدید با محاسبه خودکار قیمت سمت سرور، بررسی تداخل سالن (EXCLUDE) و ثبت audit_logs
 */
export async function createCeremony(req, res, next) {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};

    const resolvedType = resolveCeremonyType(body.ceremony_type);
    const customerName = typeof body.customer_name === 'string' ? body.customer_name.trim() : '';
    if (customerName.length < 2 || customerName.length > 120) {
      throw new AppError('نام مشتری باید بین ۲ تا ۱۲۰ کاراکتر باشد.', 400, 'VALIDATION_ERROR');
    }

    const customerPhone = normalizePhone(body.customer_phone);
    if (!PHONE_REGEX.test(customerPhone)) {
      throw new AppError('شماره تماس مشتری نامعتبر است.', 400, 'VALIDATION_ERROR');
    }

    const startDate = parseStartDateTime(body.start_datetime);
    const durationHours = parsePositiveNumber(body.duration_hours, 'مدت مراسم');
    const guestsCount = parsePositiveInt(body.guests_count, 'تعداد مهمانان');
    const hasFood = Boolean(body.has_food);
    const isCultural = body.is_cultural !== undefined ? Boolean(body.is_cultural) : true;
    const manualDiscountPercent = parseManualDiscountPercent(body.manual_discount_percent, 0);

    const foodId = hasFood ? parseUuid(body.food_id, 'شناسه غذا') : null;
    const foodQuantity = hasFood ? parsePositiveInt(body.food_quantity, 'تعداد پرس غذا') : 0;

    const endDate = new Date(startDate.getTime() + durationHours * 60 * 60 * 1000);
    const eventDateJalali = getTehranJalaliFromDate(startDate);

    const created = await withTransaction(async (client) => {
      let foodsJson = [];
      let foodUnitPrice = 0;

      if (hasFood) {
        const { rows: foodRows } = await client.query(
          `SELECT id, name, price, is_active FROM foods WHERE id = $1 FOR UPDATE`,
          [foodId]
        );
        if (foodRows.length === 0 || !foodRows[0].is_active) {
          throw new AppError('غذای انتخاب‌شده یافت نشد یا غیرفعال است.', 404, 'NOT_FOUND');
        }
        const food = foodRows[0];
        foodUnitPrice = Number(food.price);
        foodsJson = [
          {
            food_id: food.id,
            name: food.name,
            unit_price: foodUnitPrice,
            quantity: foodQuantity,
            total: foodUnitPrice * foodQuantity,
          },
        ];
      }

      const settingsList = await getAllSettings(client);
      const settingsMap = Object.fromEntries(settingsList.map((item) => [item.key, item.value]));
      const activeRates = resolveCeremonyRates(settingsMap);

      const pricing = calculateCeremonyPricing({
        dbType: resolvedType.dbType,
        durationHours,
        guestsCount,
        hasFood,
        foodUnitPrice,
        foodQuantity,
        isCultural,
        manualDiscountPercent,
        rates: activeRates,
      });

      let insertedRow;
      try {
        const { rows } = await client.query(
          `INSERT INTO ceremonies (
             event_type, event_label, has_food, foods_json,
             customer_name, phone, event_date_jalali,
             start_at, end_at, duration_hours, guests_count, is_cultural,
             hourly_rate_snapshot, hourly_cost, catering_rate_snapshot, catering_cost,
             food_cost, base_price, cultural_discount,
             manual_discount_percent, manual_discount_amount, total_price,
             status, is_settled, created_by
           )
           VALUES (
             $1, $2, $3, $4::jsonb,
             $5, $6, $7,
             $8::timestamptz, $9::timestamptz, $10, $11, $12,
             $13, $14, $15, $16,
             $17, $18, $19,
             $20, $21, $22,
             'scheduled', FALSE, $23
           )
           RETURNING *`,
          [
            resolvedType.dbType,
            resolvedType.label,
            pricing.has_food,
            JSON.stringify(foodsJson),
            customerName,
            customerPhone,
            eventDateJalali,
            startDate.toISOString(),
            endDate.toISOString(),
            pricing.duration_hours,
            pricing.guests_count,
            pricing.is_cultural,
            pricing.hourly_rate,
            pricing.hourly_cost,
            pricing.per_person_reception,
            pricing.reception_amount,
            pricing.food_amount,
            pricing.base_amount,
            pricing.cultural_discount_amount,
            pricing.manual_discount_percent,
            pricing.manual_discount_amount,
            pricing.final_amount,
            req.user.id,
          ]
        );
        insertedRow = rows[0];
      } catch (err) {
        throw mapCeremonyConstraintError(err);
      }

      await recordAuditLog({
        client,
        req,
        actorUserId: req.user.id,
        action: 'CEREMONY_CREATED',
        entityType: 'ceremonies',
        entityId: insertedRow.id,
        afterJson: {
          ceremony_type: resolvedType.apiType,
          customer_name: customerName,
          event_date_jalali: eventDateJalali,
          has_food: pricing.has_food,
          final_amount: pricing.final_amount,
        },
      });

      return formatCeremony(insertedRow);
    });

    return res.status(201).json(created);
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/ceremonies/:id
 * دریافت جزئیات یک مراسم
 */
export async function getCeremonyById(req, res, next) {
  try {
    const ceremonyId = parseUuid(req.params.id);
    const { rows } = await query(`SELECT * FROM ceremonies WHERE id = $1 LIMIT 1`, [ceremonyId]);

    if (rows.length === 0) {
      throw new AppError('مراسم مورد نظر یافت نشد.', 404, 'NOT_FOUND');
    }

    return res.status(200).json(formatCeremony(rows[0]));
  } catch (err) {
    return next(err);
  }
}

/**
 * PUT /api/ceremonies/:id
 * ویرایش مراسم (فقط پیش از تسویه/لغو) و محاسبه مجدد تمام مبالغ سمت سرور
 */
export async function updateCeremony(req, res, next) {
  try {
    const ceremonyId = parseUuid(req.params.id);
    const body = req.body && typeof req.body === 'object' ? req.body : {};

    const updated = await withTransaction(async (client) => {
      const { rows: existingRows } = await client.query(
        `SELECT * FROM ceremonies WHERE id = $1 FOR UPDATE`,
        [ceremonyId]
      );

      if (existingRows.length === 0) {
        throw new AppError('مراسم مورد نظر یافت نشد.', 404, 'NOT_FOUND');
      }

      const current = existingRows[0];
      if (current.is_settled || current.status === 'cancelled' || current.status === 'settled') {
        throw new AppError(
          'مراسم تسویه‌شده یا لغوشده قابل ویرایش نیست.',
          409,
          'INVALID_STATE_TRANSITION'
        );
      }

      const resolvedType = Object.hasOwn(body, 'ceremony_type')
        ? resolveCeremonyType(body.ceremony_type)
        : resolveCeremonyType(current.event_type);

      const nextCustomerName = Object.hasOwn(body, 'customer_name')
        ? typeof body.customer_name === 'string'
          ? body.customer_name.trim()
          : ''
        : current.customer_name;
      if (nextCustomerName.length < 2 || nextCustomerName.length > 120) {
        throw new AppError('نام مشتری باید بین ۲ تا ۱۲۰ کاراکتر باشد.', 400, 'VALIDATION_ERROR');
      }

      const nextCustomerPhone = Object.hasOwn(body, 'customer_phone')
        ? normalizePhone(body.customer_phone)
        : current.phone;
      if (!PHONE_REGEX.test(nextCustomerPhone)) {
        throw new AppError('شماره تماس مشتری نامعتبر است.', 400, 'VALIDATION_ERROR');
      }

      const startDate = Object.hasOwn(body, 'start_datetime')
        ? parseStartDateTime(body.start_datetime)
        : new Date(current.start_at);
      const durationHours = Object.hasOwn(body, 'duration_hours')
        ? parsePositiveNumber(body.duration_hours, 'مدت مراسم')
        : Number(current.duration_hours);
      const guestsCount = Object.hasOwn(body, 'guests_count')
        ? parsePositiveInt(body.guests_count, 'تعداد مهمانان')
        : Number(current.guests_count);
      const hasFood = Object.hasOwn(body, 'has_food')
        ? Boolean(body.has_food)
        : Boolean(current.has_food);
      const isCultural = Object.hasOwn(body, 'is_cultural')
        ? Boolean(body.is_cultural)
        : Boolean(current.is_cultural);
      const manualDiscountPercent = Object.hasOwn(body, 'manual_discount_percent')
        ? parseManualDiscountPercent(body.manual_discount_percent, 0)
        : Number(current.manual_discount_percent);

      let foodsJson = [];
      let foodUnitPrice = 0;
      let foodQuantity = 0;

      if (hasFood) {
        const currentFood = Array.isArray(current.foods_json) ? current.foods_json[0] : null;
        if (Object.hasOwn(body, 'food_id') || !currentFood) {
          const foodId = parseUuid(body.food_id, 'شناسه غذا');
          foodQuantity = Object.hasOwn(body, 'food_quantity')
            ? parsePositiveInt(body.food_quantity, 'تعداد پرس غذا')
            : currentFood
              ? Number(currentFood.quantity)
              : 0;
          if (!Number.isSafeInteger(foodQuantity) || foodQuantity < 1) {
            throw new AppError('تعداد پرس غذا باید عدد صحیح مثبت باشد.', 400, 'VALIDATION_ERROR');
          }

          const { rows: foodRows } = await client.query(
            `SELECT id, name, price, is_active FROM foods WHERE id = $1 FOR UPDATE`,
            [foodId]
          );
          if (foodRows.length === 0 || !foodRows[0].is_active) {
            throw new AppError('غذای انتخاب‌شده یافت نشد یا غیرفعال است.', 404, 'NOT_FOUND');
          }
          const food = foodRows[0];
          foodUnitPrice = Number(food.price);
          foodsJson = [
            {
              food_id: food.id,
              name: food.name,
              unit_price: foodUnitPrice,
              quantity: foodQuantity,
              total: foodUnitPrice * foodQuantity,
            },
          ];
        } else {
          foodUnitPrice = Number(currentFood.unit_price);
          foodQuantity = Object.hasOwn(body, 'food_quantity')
            ? parsePositiveInt(body.food_quantity, 'تعداد پرس غذا')
            : Number(currentFood.quantity);
          foodsJson = [
            {
              ...currentFood,
              quantity: foodQuantity,
              total: foodUnitPrice * foodQuantity,
            },
          ];
        }
      }

      const endDate = new Date(startDate.getTime() + durationHours * 60 * 60 * 1000);
      const eventDateJalali = getTehranJalaliFromDate(startDate);

      const settingsList = await getAllSettings(client);
      const settingsMap = Object.fromEntries(settingsList.map((item) => [item.key, item.value]));
      const activeRates = resolveCeremonyRates(settingsMap);

      const pricing = calculateCeremonyPricing({
        dbType: resolvedType.dbType,
        durationHours,
        guestsCount,
        hasFood,
        foodUnitPrice,
        foodQuantity,
        isCultural,
        manualDiscountPercent,
        rates: activeRates,
      });

      let updatedRow;
      try {
        const { rows } = await client.query(
          `UPDATE ceremonies
           SET event_type = $1,
               event_label = $2,
               has_food = $3,
               foods_json = $4::jsonb,
               customer_name = $5,
               phone = $6,
               event_date_jalali = $7,
               start_at = $8::timestamptz,
               end_at = $9::timestamptz,
               duration_hours = $10,
               guests_count = $11,
               is_cultural = $12,
               hourly_rate_snapshot = $13,
               hourly_cost = $14,
               catering_rate_snapshot = $15,
               catering_cost = $16,
               food_cost = $17,
               base_price = $18,
               cultural_discount = $19,
               manual_discount_percent = $20,
               manual_discount_amount = $21,
               total_price = $22
           WHERE id = $23
           RETURNING *`,
          [
            resolvedType.dbType,
            resolvedType.label,
            pricing.has_food,
            JSON.stringify(foodsJson),
            nextCustomerName,
            nextCustomerPhone,
            eventDateJalali,
            startDate.toISOString(),
            endDate.toISOString(),
            pricing.duration_hours,
            pricing.guests_count,
            pricing.is_cultural,
            pricing.hourly_rate,
            pricing.hourly_cost,
            pricing.per_person_reception,
            pricing.reception_amount,
            pricing.food_amount,
            pricing.base_amount,
            pricing.cultural_discount_amount,
            pricing.manual_discount_percent,
            pricing.manual_discount_amount,
            pricing.final_amount,
            ceremonyId,
          ]
        );
        updatedRow = rows[0];
      } catch (err) {
        throw mapCeremonyConstraintError(err);
      }

      await recordAuditLog({
        client,
        req,
        actorUserId: req.user.id,
        action: 'CEREMONY_UPDATED',
        entityType: 'ceremonies',
        entityId: ceremonyId,
        beforeJson: {
          ceremony_type: CEREMONY_DB_TO_API_TYPE[current.event_type] || current.event_type,
          event_date_jalali: current.event_date_jalali,
          final_amount: Number(current.total_price),
        },
        afterJson: {
          ceremony_type: resolvedType.apiType,
          event_date_jalali: eventDateJalali,
          final_amount: pricing.final_amount,
        },
      });

      return formatCeremony(updatedRow);
    });

    return res.status(200).json(updated);
  } catch (err) {
    return next(err);
  }
}

/**
 * DELETE /api/ceremonies/:id
 * حذف/لغو نرم مراسم (فقط ADMIN) با آزادسازی بازه زمانی EXCLUDE و ثبت در audit_logs
 */
export async function deleteCeremony(req, res, next) {
  try {
    const ceremonyId = parseUuid(req.params.id);
    const reason =
      typeof req.body?.reason === 'string' && req.body.reason.trim().length > 0
        ? req.body.reason.trim().slice(0, 500)
        : 'حذف توسط مدیر';

    const cancelled = await withTransaction(async (client) => {
      const { rows: existingRows } = await client.query(
        `SELECT * FROM ceremonies WHERE id = $1 FOR UPDATE`,
        [ceremonyId]
      );

      if (existingRows.length === 0) {
        throw new AppError('مراسم مورد نظر یافت نشد.', 404, 'NOT_FOUND');
      }

      const current = existingRows[0];
      if (current.is_settled || current.status === 'settled') {
        throw new AppError('مراسم تسویه‌شده قابل حذف نیست.', 409, 'INVALID_STATE_TRANSITION');
      }

      const { rows } = await client.query(
        `UPDATE ceremonies
         SET status = 'cancelled',
             cancel_reason = $1
         WHERE id = $2
         RETURNING *`,
        [reason, ceremonyId]
      );

      await recordAuditLog({
        client,
        req,
        actorUserId: req.user.id,
        action: 'CEREMONY_DELETED',
        entityType: 'ceremonies',
        entityId: ceremonyId,
        beforeJson: { status: current.status, event_date_jalali: current.event_date_jalali },
        afterJson: { status: 'cancelled', reason },
      });

      return formatCeremony(rows[0]);
    });

    return res.status(200).json({
      message: 'مراسم با موفقیت حذف/لغو شد.',
      ceremony: cancelled,
    });
  } catch (err) {
    return next(err);
  }
}
