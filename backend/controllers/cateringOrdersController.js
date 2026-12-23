import { query, withTransaction } from '../db.js';
import { AppError } from '../middleware/errorHandler.js';
import { calculateOrderLinePricing } from '../services/pricingService.js';
import { getSettingByKey } from '../services/settingsService.js';
import { recordAuditLog } from '../utils/audit.js';
import { getTodayJalali } from '../utils/jalaliDate.js';
import { normalizeDigits } from '../utils/normalizeDigits.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function parseUuid(rawId, label) {
  if (typeof rawId !== 'string' || !UUID_REGEX.test(rawId.trim())) {
    throw new AppError(`${label} نامعتبر است.`, 400, 'VALIDATION_ERROR');
  }
  return rawId.trim();
}

function parsePositiveQuantity(rawValue) {
  if (typeof rawValue === 'boolean' || rawValue === null || rawValue === undefined || rawValue === '') {
    throw new AppError('تعداد سفارش باید عدد صحیح مثبت باشد.', 400, 'VALIDATION_ERROR');
  }
  const normalized =
    typeof rawValue === 'number' ? String(rawValue) : normalizeDigits(rawValue).trim();
  if (!/^\d+$/.test(normalized)) {
    throw new AppError('تعداد سفارش باید عدد صحیح مثبت باشد.', 400, 'VALIDATION_ERROR');
  }
  const qty = Number.parseInt(normalized, 10);
  if (!Number.isSafeInteger(qty) || qty < 1) {
    throw new AppError('تعداد سفارش باید حداقل ۱ باشد.', 400, 'VALIDATION_ERROR');
  }
  return qty;
}

function parseManualDiscountPercent(rawValue) {
  if (rawValue === undefined || rawValue === null || rawValue === '') {
    return 0;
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

function formatCateringOrder(row) {
  return {
    id: row.id,
    reservation_id: row.reservation_id,
    item_id: row.catering_item_id,
    item_name: row.item_name_snapshot,
    unit_price: Number(row.unit_price_snapshot),
    customer_name: row.customer_name,
    phone: row.phone,
    quantity: Number(row.quantity),
    is_cultural: Boolean(row.is_cultural),
    base_amount: Number(row.base_price),
    cultural_discount_amount: Number(row.cultural_discount),
    manual_discount_percent: Number(row.manual_discount_percent),
    manual_discount_amount: Number(row.manual_discount_amount),
    final_amount: Number(row.total_price),
    order_date_jalali: row.order_date_jalali,
    is_settled: Boolean(row.is_settled),
    invoice_id: row.invoice_id || null,
    created_by: row.created_by || null,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

/**
 * GET /api/catering-orders?reservation_id=...
 * لیست سفارش‌های نوشیدنی و پذیرایی (با فیلتر اختیاری reservation_id)
 */
export async function listCateringOrders(req, res, next) {
  try {
    if (req.query?.reservation_id !== undefined) {
      const reservationId = parseUuid(req.query.reservation_id, 'شناسه رزرو');
      const { rows } = await query(
        `SELECT * FROM catering_orders
         WHERE reservation_id = $1
         ORDER BY created_at DESC`,
        [reservationId]
      );
      return res.status(200).json(rows.map(formatCateringOrder));
    }

    const { rows } = await query(
      `SELECT * FROM catering_orders ORDER BY created_at DESC LIMIT 200`
    );
    return res.status(200).json(rows.map(formatCateringOrder));
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/catering-orders
 * ثبت سفارش نوشیدنی متصل به رزرو active با قفل کردن قیمت از catering_items و محاسبه تخفیف فرهنگی ۱۰٪
 */
export async function createCateringOrder(req, res, next) {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const reservationId = parseUuid(body.reservation_id, 'شناسه رزرو');
    const itemId = parseUuid(body.item_id, 'شناسه نوشیدنی');
    const quantity = parsePositiveQuantity(body.quantity);
    const manualDiscountPercent = parseManualDiscountPercent(body.manual_discount_percent);
    const orderDateJalali = getTodayJalali();

    const created = await withTransaction(async (client) => {
      const { rows: resRows } = await client.query(
        `SELECT id, customer_name, phone, is_cultural, status
         FROM reservations
         WHERE id = $1
         FOR UPDATE`,
        [reservationId]
      );

      if (resRows.length === 0) {
        throw new AppError('رزرو مورد نظر یافت نشد.', 404, 'NOT_FOUND');
      }

      const reservation = resRows[0];
      if (reservation.status !== 'active') {
        throw new AppError(
          'ثبت سفارش نوشیدنی فقط برای رزروهای در وضعیت فعال (active) مجاز است.',
          409,
          'INVALID_STATE_TRANSITION'
        );
      }

      const { rows: itemRows } = await client.query(
        `SELECT id, name, price, is_active
         FROM catering_items
         WHERE id = $1
         FOR UPDATE`,
        [itemId]
      );

      if (itemRows.length === 0 || !itemRows[0].is_active) {
        throw new AppError('آیتم نوشیدنی انتخاب‌شده یافت نشد یا غیرفعال است.', 404, 'NOT_FOUND');
      }

      const item = itemRows[0];
      const discountSetting = await getSettingByKey('cultural_discount_percent', client);
      const rawDiscountPct = discountSetting ? Number(discountSetting.value) : 10;
      const culturalDiscountPercent =
        Number.isFinite(rawDiscountPct) && rawDiscountPct >= 0 && rawDiscountPct <= 100
          ? rawDiscountPct
          : 10;

      const pricing = calculateOrderLinePricing({
        unitPrice: item.price,
        quantity,
        isCultural: Boolean(reservation.is_cultural),
        culturalDiscountPercent,
        manualDiscountPercent,
      });

      const { rows: insertedRows } = await client.query(
        `INSERT INTO catering_orders (
           catering_item_id, reservation_id, item_name_snapshot, unit_price_snapshot,
           customer_name, phone, quantity, is_cultural,
           base_price, cultural_discount, manual_discount_percent,
           manual_discount_amount, total_price, order_date_jalali,
           is_settled, created_by
         )
         VALUES (
           $1, $2, $3, $4,
           $5, $6, $7, $8,
           $9, $10, $11,
           $12, $13, $14,
           FALSE, $15
         )
         RETURNING *`,
        [
          item.id,
          reservation.id,
          item.name,
          pricing.unit_price,
          reservation.customer_name,
          reservation.phone,
          pricing.quantity,
          Boolean(reservation.is_cultural),
          pricing.base_amount,
          pricing.cultural_discount_amount,
          pricing.manual_discount_percent,
          pricing.manual_discount_amount,
          pricing.final_amount,
          orderDateJalali,
          req.user.id,
        ]
      );

      const order = insertedRows[0];

      await recordAuditLog({
        client,
        req,
        actorUserId: req.user.id,
        action: 'CATERING_ORDER_CREATED',
        entityType: 'catering_orders',
        entityId: order.id,
        afterJson: {
          reservation_id: reservation.id,
          item_id: item.id,
          quantity: pricing.quantity,
          unit_price: pricing.unit_price,
          final_amount: pricing.final_amount,
        },
      });

      return formatCateringOrder(order);
    });

    return res.status(201).json(created);
  } catch (err) {
    return next(err);
  }
}

/**
 * DELETE /api/catering-orders/:id
 * حذف سفارش نوشیدنی (فقط پیش از تسویه؛ RECEPTION محدود به سفارش‌های همان روز)
 */
export async function deleteCateringOrder(req, res, next) {
  try {
    const orderId = parseUuid(req.params.id, 'شناسه سفارش نوشیدنی');
    const todayJalali = getTodayJalali();

    await withTransaction(async (client) => {
      const { rows: existingRows } = await client.query(
        `SELECT * FROM catering_orders WHERE id = $1 FOR UPDATE`,
        [orderId]
      );

      if (existingRows.length === 0) {
        throw new AppError('سفارش نوشیدنی یافت نشد.', 404, 'NOT_FOUND');
      }

      const current = existingRows[0];
      if (current.is_settled) {
        throw new AppError(
          'سفارش نوشیدنی تسویه‌شده قابل حذف نیست.',
          409,
          'INVALID_STATE_TRANSITION'
        );
      }

      if (req.user.role === 'RECEPTION' && current.order_date_jalali !== todayJalali) {
        await recordAuditLog({
          req,
          actorUserId: req.user.id,
          action: 'ACCESS_DENIED',
          entityType: 'catering_orders',
          entityId: orderId,
          afterJson: { reason: 'reception_delete_previous_day_order' },
        });
        throw new AppError(
          'نقش پذیرش فقط مجاز به حذف سفارش‌های تسویه‌نشده همان روز است.',
          403,
          'FORBIDDEN'
        );
      }

      await client.query(`DELETE FROM catering_orders WHERE id = $1`, [orderId]);

      await recordAuditLog({
        client,
        req,
        actorUserId: req.user.id,
        action: 'CATERING_ORDER_DELETED',
        entityType: 'catering_orders',
        entityId: orderId,
        beforeJson: {
          reservation_id: current.reservation_id,
          item_name: current.item_name_snapshot,
          quantity: Number(current.quantity),
          final_amount: Number(current.total_price),
        },
      });
    });

    return res.status(200).json({ message: 'سفارش نوشیدنی با موفقیت حذف شد.' });
  } catch (err) {
    return next(err);
  }
}
