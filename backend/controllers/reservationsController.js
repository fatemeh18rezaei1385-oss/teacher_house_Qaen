import { query, withTransaction } from '../db.js';
import { AppError } from '../middleware/errorHandler.js';
import { calculateSuiteReservationPricing } from '../services/pricingService.js';
import { recordAuditLog } from '../utils/audit.js';
import { calculateNights, parseReservationDate } from '../utils/jalaliDate.js';
import { normalizeDigits, normalizePhone } from '../utils/normalizeDigits.js';

const VALID_STATUSES = new Set(['active', 'checked_out', 'settled', 'cancelled']);
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/;
const PHONE_REGEX = /^0?\d{10}$/;
const OVERLAP_ERROR_MESSAGE = 'این سوئیت در این تاریخ رزرو شده است';

const RESERVATION_SELECT_SQL = `
  SELECT
    r.id,
    r.suite_id,
    s.name AS suite_name,
    r.customer_name,
    r.phone,
    r.is_cultural,
    r.check_in_jalali,
    r.check_out_jalali,
    r.check_in_gregorian,
    r.check_out_gregorian,
    r.check_in_time,
    r.check_out_time,
    r.nights,
    r.unit_free_rate_snapshot,
    r.base_price,
    r.cultural_discount,
    r.manual_discount_percent,
    r.manual_discount_amount,
    r.total_price,
    r.status,
    r.cancel_reason,
    r.notes,
    r.invoice_id,
    r.checked_out_at,
    r.settled_at,
    r.cleaned_at,
    r.created_by,
    r.created_at,
    r.updated_at
  FROM reservations r
  LEFT JOIN suites s ON s.id = r.suite_id
`;

function parseUuid(rawId, label = 'شناسه رزرو') {
  if (typeof rawId !== 'string' || !UUID_REGEX.test(rawId.trim())) {
    throw new AppError(`${label} نامعتبر است.`, 400, 'VALIDATION_ERROR');
  }
  return rawId.trim();
}

function parseSuiteId(rawId) {
  if (rawId === null || rawId === undefined || typeof rawId === 'boolean' || rawId === '') {
    throw new AppError('شناسه سوئیت الزامی است.', 400, 'VALIDATION_ERROR');
  }
  const normalized = typeof rawId === 'number' ? String(rawId) : normalizeDigits(rawId).trim();
  if (!/^\d+$/.test(normalized)) {
    throw new AppError('شناسه سوئیت نامعتبر است.', 400, 'VALIDATION_ERROR');
  }
  const id = Number.parseInt(normalized, 10);
  if (!Number.isSafeInteger(id) || id < 1 || id > 13) {
    throw new AppError('شناسه سوئیت باید عددی بین ۱ تا ۱۳ باشد.', 400, 'VALIDATION_ERROR');
  }
  return id;
}

function parseTime(rawTime, fallback) {
  if (rawTime === undefined || rawTime === null || rawTime === '') {
    return fallback;
  }
  if (typeof rawTime !== 'string') {
    throw new AppError('فرمت ساعت نامعتبر است.', 400, 'VALIDATION_ERROR');
  }
  const normalized = normalizeDigits(rawTime).trim();
  const match = TIME_REGEX.exec(normalized);
  if (!match) {
    throw new AppError('فرمت ساعت باید به‌صورت HH:MM باشد.', 400, 'VALIDATION_ERROR');
  }
  return `${match[1]}:${match[2]}`;
}

function parseManualDiscountPercent(rawValue, fallback = 0) {
  if (rawValue === undefined || rawValue === null || rawValue === '') {
    return fallback;
  }
  if (typeof rawValue === 'boolean') {
    throw new AppError('درصد تخفیف دستی نامعتبر است.', 400, 'VALIDATION_ERROR');
  }
  const normalized =
    typeof rawValue === 'number' ? String(rawValue) : normalizeDigits(rawValue).trim();
  const value = Number(normalized);
  if (!Number.isFinite(value) || value < 0 || value > 100) {
    throw new AppError('درصد تخفیف دستی باید عددی بین ۰ تا ۱۰۰ باشد.', 400, 'VALIDATION_ERROR');
  }
  return value;
}

function formatDateOnly(val) {
  if (!val) return null;
  if (typeof val === 'string') return val.slice(0, 10);
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  return String(val);
}

function formatTimeOnly(val) {
  if (!val) return null;
  return String(val).slice(0, 5);
}

function formatReservation(row) {
  return {
    id: row.id,
    suite_id: row.suite_id,
    suite_name: row.suite_name || null,
    guest_name: row.customer_name,
    guest_phone: row.phone,
    is_cultural: Boolean(row.is_cultural),
    check_in_date: row.check_in_jalali,
    check_out_date: row.check_out_jalali,
    check_in_gregorian: formatDateOnly(row.check_in_gregorian),
    check_out_gregorian: formatDateOnly(row.check_out_gregorian),
    check_in_time: formatTimeOnly(row.check_in_time),
    check_out_time: formatTimeOnly(row.check_out_time),
    nights_count: Number(row.nights),
    unit_free_rate_snapshot: Number(row.unit_free_rate_snapshot),
    base_amount: Number(row.base_price),
    cultural_discount_amount: Number(row.cultural_discount),
    manual_discount_percent: Number(row.manual_discount_percent),
    manual_discount_amount: Number(row.manual_discount_amount),
    final_amount: Number(row.total_price),
    status: row.status,
    cancel_reason: row.cancel_reason || null,
    notes: row.notes || null,
    invoice_id: row.invoice_id || null,
    checked_out_at: row.checked_out_at || null,
    settled_at: row.settled_at || null,
    cleaned_at: row.cleaned_at || null,
    created_by: row.created_by || null,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function mapReservationConstraintError(err) {
  if (err?.code === '23P01') {
    return new AppError(OVERLAP_ERROR_MESSAGE, 409, 'CONFLICT');
  }
  return err;
}

/**
 * GET /api/reservations
 * لیست رزروها با فیلترهای اختیاری status، suite_id و date
 */
export async function listReservations(req, res, next) {
  try {
    const conditions = [];
    const params = [];

    if (req.query?.status !== undefined) {
      if (typeof req.query.status !== 'string' || !VALID_STATUSES.has(req.query.status.trim())) {
        throw new AppError(
          'مقدار status نامعتبر است. مقادیر مجاز: active، checked_out، settled، cancelled',
          400,
          'VALIDATION_ERROR'
        );
      }
      params.push(req.query.status.trim());
      conditions.push(`r.status = $${params.length}`);
    }

    if (req.query?.suite_id !== undefined) {
      const suiteId = parseSuiteId(req.query.suite_id);
      params.push(suiteId);
      conditions.push(`r.suite_id = $${params.length}`);
    }

    if (req.query?.date !== undefined) {
      const parsedDate = parseReservationDate(req.query.date);
      if (!parsedDate) {
        throw new AppError(
          'فرمت date نامعتبر است. از YYYY/MM/DD (شمسی) یا YYYY-MM-DD (میلادی) استفاده کنید.',
          400,
          'VALIDATION_ERROR'
        );
      }
      params.push(parsedDate.gregorian);
      conditions.push(
        `daterange(r.check_in_gregorian, r.check_out_gregorian, '[)') @> $${params.length}::date`
      );
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const { rows } = await query(
      `${RESERVATION_SELECT_SQL} ${whereClause} ORDER BY r.check_in_gregorian DESC, r.created_at DESC`,
      params
    );

    return res.status(200).json(rows.map(formatReservation));
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/reservations
 * ثبت رزرو جدید با محاسبه خودکار مبالغ سمت سرور، بررسی تداخل با EXCLUDE و تغییر وضعیت سوئیت به occupied
 */
export async function createReservation(req, res, next) {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};

    const suiteId = parseSuiteId(body.suite_id);
    const guestName = typeof body.guest_name === 'string' ? body.guest_name.trim() : '';
    if (guestName.length < 2 || guestName.length > 120) {
      throw new AppError('نام مهمان باید بین ۲ تا ۱۲۰ کاراکتر باشد.', 400, 'VALIDATION_ERROR');
    }

    const guestPhone = normalizePhone(body.guest_phone);
    if (!PHONE_REGEX.test(guestPhone)) {
      throw new AppError('شماره تماس مهمان نامعتبر است.', 400, 'VALIDATION_ERROR');
    }

    const checkIn = parseReservationDate(body.check_in_date);
    const checkOut = parseReservationDate(body.check_out_date);
    if (!checkIn || !checkOut) {
      throw new AppError(
        'تاریخ ورود و خروج باید معتبر باشند (YYYY/MM/DD شمسی یا YYYY-MM-DD میلادی).',
        400,
        'VALIDATION_ERROR'
      );
    }

    const nights = calculateNights(checkIn, checkOut);
    if (nights < 1) {
      throw new AppError('تاریخ خروج باید بعد از تاریخ ورود باشد.', 400, 'VALIDATION_ERROR');
    }

    const checkInTime = parseTime(body.check_in_time, '14:00');
    const checkOutTime = parseTime(body.check_out_time, '12:00');
    const isCultural = Boolean(body.is_cultural);
    const manualDiscountPercent = parseManualDiscountPercent(body.manual_discount_percent, 0);
    const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 1000) : null;

    const created = await withTransaction(async (client) => {
      const { rows: suiteRows } = await client.query(
        `SELECT id, name, free_rate, cultural_rate, status
         FROM suites
         WHERE id = $1
         FOR UPDATE`,
        [suiteId]
      );

      if (suiteRows.length === 0) {
        throw new AppError('سوئیت مورد نظر یافت نشد.', 404, 'NOT_FOUND');
      }

      const suite = suiteRows[0];

      const pricing = calculateSuiteReservationPricing({
        nights,
        freeRate: suite.free_rate,
        culturalRate: suite.cultural_rate,
        isCultural,
        manualDiscountPercent,
      });

      let insertedRow;
      try {
        const { rows: insertedRows } = await client.query(
          `INSERT INTO reservations (
             suite_id, customer_name, phone, is_cultural,
             check_in_jalali, check_out_jalali, check_in_gregorian, check_out_gregorian,
             check_in_time, check_out_time, nights,
             unit_free_rate_snapshot, base_price, cultural_discount,
             manual_discount_percent, manual_discount_amount, total_price,
             status, notes, created_by
           )
           VALUES (
             $1, $2, $3, $4,
             $5, $6, $7::date, $8::date,
             $9::time, $10::time, $11,
             $12, $13, $14,
             $15, $16, $17,
             'active', $18, $19
           )
           RETURNING *`,
          [
            suiteId,
            guestName,
            guestPhone,
            isCultural,
            checkIn.jalali,
            checkOut.jalali,
            checkIn.gregorian,
            checkOut.gregorian,
            checkInTime,
            checkOutTime,
            pricing.nights_count,
            pricing.unit_free_rate_snapshot,
            pricing.base_amount,
            pricing.cultural_discount_amount,
            pricing.manual_discount_percent,
            pricing.manual_discount_amount,
            pricing.final_amount,
            notes,
            req.user.id,
          ]
        );
        insertedRow = insertedRows[0];
      } catch (err) {
        throw mapReservationConstraintError(err);
      }

      await client.query(`UPDATE suites SET status = 'occupied' WHERE id = $1`, [suiteId]);

      await recordAuditLog({
        client,
        req,
        actorUserId: req.user.id,
        action: 'RESERVATION_CREATED',
        entityType: 'reservations',
        entityId: insertedRow.id,
        afterJson: {
          suite_id: suiteId,
          guest_name: guestName,
          check_in_date: checkIn.jalali,
          check_out_date: checkOut.jalali,
          nights_count: pricing.nights_count,
          final_amount: pricing.final_amount,
        },
      });

      return formatReservation({ ...insertedRow, suite_name: suite.name });
    });

    return res.status(201).json(created);
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/reservations/:id
 * جزئیات یک رزرو همراه با سفارش‌های غذا، نوشیدنی و مراسم‌های مرتبط (بر اساس شماره تماس مهمان)
 */
export async function getReservationById(req, res, next) {
  try {
    const reservationId = parseUuid(req.params.id);

    const { rows: resRows } = await query(
      `${RESERVATION_SELECT_SQL} WHERE r.id = $1 LIMIT 1`,
      [reservationId]
    );

    if (resRows.length === 0) {
      throw new AppError('رزرو مورد نظر یافت نشد.', 404, 'NOT_FOUND');
    }

    const reservation = resRows[0];

    const [foodOrdersRes, cateringOrdersRes, ceremoniesRes] = await Promise.all([
      query(
        `SELECT id, food_id, food_name_snapshot, unit_price_snapshot, quantity,
                is_cultural, base_price, cultural_discount, manual_discount_percent,
                manual_discount_amount, total_price, order_date_jalali, is_settled, created_at
         FROM food_orders
         WHERE reservation_id = $1
         ORDER BY created_at DESC`,
        [reservationId]
      ),
      query(
        `SELECT id, catering_item_id, item_name_snapshot, unit_price_snapshot, quantity,
                is_cultural, base_price, cultural_discount, manual_discount_percent,
                manual_discount_amount, total_price, order_date_jalali, is_settled, created_at
         FROM catering_orders
         WHERE reservation_id = $1
         ORDER BY created_at DESC`,
        [reservationId]
      ),
      query(
        `SELECT id, event_type, event_label, has_food, foods_json, event_date_jalali,
                start_at, end_at, duration_hours, guests_count, is_cultural,
                base_price, cultural_discount, manual_discount_percent,
                manual_discount_amount, total_price, status, is_settled, created_at
         FROM ceremonies
         WHERE phone = $1 AND status <> 'cancelled'
         ORDER BY start_at DESC`,
        [reservation.phone]
      ),
    ]);

    return res.status(200).json({
      ...formatReservation(reservation),
      food_orders: foodOrdersRes.rows.map((row) => ({
        ...row,
        unit_price_snapshot: Number(row.unit_price_snapshot),
        base_price: Number(row.base_price),
        cultural_discount: Number(row.cultural_discount),
        manual_discount_percent: Number(row.manual_discount_percent),
        manual_discount_amount: Number(row.manual_discount_amount),
        total_price: Number(row.total_price),
      })),
      catering_orders: cateringOrdersRes.rows.map((row) => ({
        ...row,
        unit_price_snapshot: Number(row.unit_price_snapshot),
        base_price: Number(row.base_price),
        cultural_discount: Number(row.cultural_discount),
        manual_discount_percent: Number(row.manual_discount_percent),
        manual_discount_amount: Number(row.manual_discount_amount),
        total_price: Number(row.total_price),
      })),
      ceremonies: ceremoniesRes.rows.map((row) => ({
        ...row,
        duration_hours: Number(row.duration_hours),
        base_price: Number(row.base_price),
        cultural_discount: Number(row.cultural_discount),
        manual_discount_percent: Number(row.manual_discount_percent),
        manual_discount_amount: Number(row.manual_discount_amount),
        total_price: Number(row.total_price),
      })),
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * PUT /api/reservations/:id
 * ویرایش رزرو (فقط در وضعیت active) با محاسبه مجدد خودکار مبالغ سمت سرور
 */
export async function updateReservation(req, res, next) {
  try {
    const reservationId = parseUuid(req.params.id);
    const body = req.body && typeof req.body === 'object' ? req.body : {};

    const updated = await withTransaction(async (client) => {
      const { rows: existingRows } = await client.query(
        `SELECT * FROM reservations WHERE id = $1 FOR UPDATE`,
        [reservationId]
      );

      if (existingRows.length === 0) {
        throw new AppError('رزرو مورد نظر یافت نشد.', 404, 'NOT_FOUND');
      }

      const current = existingRows[0];
      if (current.status !== 'active') {
        throw new AppError(
          'فقط رزروهای در وضعیت فعال (active) قابل ویرایش هستند.',
          409,
          'INVALID_STATE_TRANSITION'
        );
      }

      const nextSuiteId = Object.hasOwn(body, 'suite_id')
        ? parseSuiteId(body.suite_id)
        : current.suite_id;

      const nextGuestName = Object.hasOwn(body, 'guest_name')
        ? typeof body.guest_name === 'string'
          ? body.guest_name.trim()
          : ''
        : current.customer_name;
      if (nextGuestName.length < 2 || nextGuestName.length > 120) {
        throw new AppError('نام مهمان باید بین ۲ تا ۱۲۰ کاراکتر باشد.', 400, 'VALIDATION_ERROR');
      }

      const nextGuestPhone = Object.hasOwn(body, 'guest_phone')
        ? normalizePhone(body.guest_phone)
        : current.phone;
      if (!PHONE_REGEX.test(nextGuestPhone)) {
        throw new AppError('شماره تماس مهمان نامعتبر است.', 400, 'VALIDATION_ERROR');
      }

      const checkIn = Object.hasOwn(body, 'check_in_date')
        ? parseReservationDate(body.check_in_date)
        : parseReservationDate(current.check_in_jalali);
      const checkOut = Object.hasOwn(body, 'check_out_date')
        ? parseReservationDate(body.check_out_date)
        : parseReservationDate(current.check_out_jalali);

      if (!checkIn || !checkOut) {
        throw new AppError('تاریخ ورود یا خروج نامعتبر است.', 400, 'VALIDATION_ERROR');
      }

      const nights = calculateNights(checkIn, checkOut);
      if (nights < 1) {
        throw new AppError('تاریخ خروج باید بعد از تاریخ ورود باشد.', 400, 'VALIDATION_ERROR');
      }

      const nextCheckInTime = Object.hasOwn(body, 'check_in_time')
        ? parseTime(body.check_in_time, formatTimeOnly(current.check_in_time))
        : formatTimeOnly(current.check_in_time);
      const nextCheckOutTime = Object.hasOwn(body, 'check_out_time')
        ? parseTime(body.check_out_time, formatTimeOnly(current.check_out_time))
        : formatTimeOnly(current.check_out_time);

      const nextIsCultural = Object.hasOwn(body, 'is_cultural')
        ? Boolean(body.is_cultural)
        : Boolean(current.is_cultural);

      const nextManualDiscountPercent = Object.hasOwn(body, 'manual_discount_percent')
        ? parseManualDiscountPercent(body.manual_discount_percent, 0)
        : Number(current.manual_discount_percent);

      const nextNotes = Object.hasOwn(body, 'notes')
        ? typeof body.notes === 'string'
          ? body.notes.trim().slice(0, 1000)
          : null
        : current.notes;

      const { rows: suiteRows } = await client.query(
        `SELECT id, name, free_rate, cultural_rate
         FROM suites
         WHERE id = $1
         FOR UPDATE`,
        [nextSuiteId]
      );

      if (suiteRows.length === 0) {
        throw new AppError('سوئیت مورد نظر یافت نشد.', 404, 'NOT_FOUND');
      }

      const suite = suiteRows[0];

      const pricing = calculateSuiteReservationPricing({
        nights,
        freeRate: suite.free_rate,
        culturalRate: suite.cultural_rate,
        isCultural: nextIsCultural,
        manualDiscountPercent: nextManualDiscountPercent,
      });

      let updatedRow;
      try {
        const { rows: updatedRows } = await client.query(
          `UPDATE reservations
           SET suite_id = $1,
               customer_name = $2,
               phone = $3,
               is_cultural = $4,
               check_in_jalali = $5,
               check_out_jalali = $6,
               check_in_gregorian = $7::date,
               check_out_gregorian = $8::date,
               check_in_time = $9::time,
               check_out_time = $10::time,
               nights = $11,
               unit_free_rate_snapshot = $12,
               base_price = $13,
               cultural_discount = $14,
               manual_discount_percent = $15,
               manual_discount_amount = $16,
               total_price = $17,
               notes = $18
           WHERE id = $19
           RETURNING *`,
          [
            nextSuiteId,
            nextGuestName,
            nextGuestPhone,
            nextIsCultural,
            checkIn.jalali,
            checkOut.jalali,
            checkIn.gregorian,
            checkOut.gregorian,
            nextCheckInTime,
            nextCheckOutTime,
            pricing.nights_count,
            pricing.unit_free_rate_snapshot,
            pricing.base_amount,
            pricing.cultural_discount_amount,
            pricing.manual_discount_percent,
            pricing.manual_discount_amount,
            pricing.final_amount,
            nextNotes,
            reservationId,
          ]
        );
        updatedRow = updatedRows[0];
      } catch (err) {
        throw mapReservationConstraintError(err);
      }

      if (nextSuiteId !== current.suite_id) {
        const { rows: otherActive } = await client.query(
          `SELECT 1 FROM reservations
           WHERE suite_id = $1 AND status IN ('active', 'checked_out') AND id <> $2
           LIMIT 1`,
          [current.suite_id, reservationId]
        );
        if (otherActive.length === 0) {
          await client.query(`UPDATE suites SET status = 'empty' WHERE id = $1`, [
            current.suite_id,
          ]);
        }
        await client.query(`UPDATE suites SET status = 'occupied' WHERE id = $1`, [nextSuiteId]);
      }

      await recordAuditLog({
        client,
        req,
        actorUserId: req.user.id,
        action: 'RESERVATION_UPDATED',
        entityType: 'reservations',
        entityId: reservationId,
        beforeJson: {
          suite_id: current.suite_id,
          check_in_date: current.check_in_jalali,
          check_out_date: current.check_out_jalali,
          final_amount: Number(current.total_price),
        },
        afterJson: {
          suite_id: nextSuiteId,
          check_in_date: checkIn.jalali,
          check_out_date: checkOut.jalali,
          final_amount: pricing.final_amount,
        },
      });

      return formatReservation({ ...updatedRow, suite_name: suite.name });
    });

    return res.status(200).json(updated);
  } catch (err) {
    return next(err);
  }
}

/**
 * DELETE /api/reservations/:id
 * حذف/لغو نرم رزرو (فقط ADMIN و فقط در وضعیت active) با حفظ سابقه در audit_logs
 */
export async function deleteReservation(req, res, next) {
  try {
    const reservationId = parseUuid(req.params.id);
    const reason =
      typeof req.body?.reason === 'string' && req.body.reason.trim().length > 0
        ? req.body.reason.trim().slice(0, 500)
        : 'حذف توسط مدیر';

    const cancelled = await withTransaction(async (client) => {
      const { rows: existingRows } = await client.query(
        `SELECT * FROM reservations WHERE id = $1 FOR UPDATE`,
        [reservationId]
      );

      if (existingRows.length === 0) {
        throw new AppError('رزرو مورد نظر یافت نشد.', 404, 'NOT_FOUND');
      }

      const current = existingRows[0];
      if (current.status !== 'active') {
        throw new AppError(
          'فقط رزروهای در وضعیت فعال (active) قابل حذف هستند.',
          409,
          'INVALID_STATE_TRANSITION'
        );
      }

      const { rows: updatedRows } = await client.query(
        `UPDATE reservations
         SET status = 'cancelled',
             cancel_reason = $1
         WHERE id = $2
         RETURNING *`,
        [reason, reservationId]
      );

      const { rows: otherActive } = await client.query(
        `SELECT 1 FROM reservations
         WHERE suite_id = $1 AND status IN ('active', 'checked_out') AND id <> $2
         LIMIT 1`,
        [current.suite_id, reservationId]
      );

      if (otherActive.length === 0) {
        await client.query(`UPDATE suites SET status = 'empty' WHERE id = $1`, [
          current.suite_id,
        ]);
      }

      await recordAuditLog({
        client,
        req,
        actorUserId: req.user.id,
        action: 'RESERVATION_DELETED',
        entityType: 'reservations',
        entityId: reservationId,
        beforeJson: { status: current.status, suite_id: current.suite_id },
        afterJson: { status: 'cancelled', reason },
      });

      return formatReservation(updatedRows[0]);
    });

    return res.status(200).json({
      message: 'رزرو با موفقیت حذف/لغو شد.',
      reservation: cancelled,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/reservations/:id/check-in
 * ثبت ورود مهمان و تغییر وضعیت به checked_out
 */
export async function checkInReservation(req, res, next) {
  try {
    const reservationId = parseUuid(req.params.id);

    const updated = await withTransaction(async (client) => {
      const { rows: existingRows } = await client.query(
        `SELECT * FROM reservations WHERE id = $1 FOR UPDATE`,
        [reservationId]
      );

      if (existingRows.length === 0) {
        throw new AppError('رزرو مورد نظر یافت نشد.', 404, 'NOT_FOUND');
      }

      const current = existingRows[0];
      if (current.status !== 'active') {
        throw new AppError(
          'این عملیات فقط برای رزروهای در وضعیت فعال (active) مجاز است.',
          409,
          'INVALID_STATE_TRANSITION'
        );
      }

      const { rows: updatedRows } = await client.query(
        `UPDATE reservations
         SET status = 'checked_out',
             checked_out_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [reservationId]
      );

      await recordAuditLog({
        client,
        req,
        actorUserId: req.user.id,
        action: 'RESERVATION_CHECKED_IN',
        entityType: 'reservations',
        entityId: reservationId,
        beforeJson: { status: current.status },
        afterJson: { status: 'checked_out' },
      });

      return formatReservation(updatedRows[0]);
    });

    return res.status(200).json(updated);
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/reservations/:id/check-out
 * ثبت خروج مهمان، تغییر وضعیت به settled و انتقال سوئیت به cleaning
 */
export async function checkOutReservation(req, res, next) {
  try {
    const reservationId = parseUuid(req.params.id);

    const updated = await withTransaction(async (client) => {
      const { rows: existingRows } = await client.query(
        `SELECT * FROM reservations WHERE id = $1 FOR UPDATE`,
        [reservationId]
      );

      if (existingRows.length === 0) {
        throw new AppError('رزرو مورد نظر یافت نشد.', 404, 'NOT_FOUND');
      }

      const current = existingRows[0];
      if (current.status !== 'active' && current.status !== 'checked_out') {
        throw new AppError(
          'این رزرو قبلاً تسویه یا لغو شده است.',
          409,
          'INVALID_STATE_TRANSITION'
        );
      }

      const { rows: updatedRows } = await client.query(
        `UPDATE reservations
         SET status = 'settled',
             settled_at = NOW(),
             checked_out_at = COALESCE(checked_out_at, NOW())
         WHERE id = $1
         RETURNING *`,
        [reservationId]
      );

      await client.query(`UPDATE suites SET status = 'cleaning' WHERE id = $1`, [
        current.suite_id,
      ]);

      await recordAuditLog({
        client,
        req,
        actorUserId: req.user.id,
        action: 'RESERVATION_CHECKED_OUT',
        entityType: 'reservations',
        entityId: reservationId,
        beforeJson: { status: current.status },
        afterJson: { status: 'settled', suite_status: 'cleaning' },
      });

      return formatReservation(updatedRows[0]);
    });

    return res.status(200).json(updated);
  } catch (err) {
    return next(err);
  }
}
