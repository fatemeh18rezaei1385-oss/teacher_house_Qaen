import { query, withTransaction } from '../db.js';
import { AppError } from '../middleware/errorHandler.js';
import { recordAuditLog } from '../utils/audit.js';
import { getTodayJalali } from '../utils/jalaliDate.js';
import { normalizeDigits } from '../utils/normalizeDigits.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_TX_TYPES = new Set(['in', 'out']);

function parseUuid(rawId, label = 'شناسه کالا') {
  if (typeof rawId !== 'string' || !UUID_REGEX.test(rawId.trim())) {
    throw new AppError(`${label} نامعتبر است.`, 400, 'VALIDATION_ERROR');
  }
  return rawId.trim();
}

function parseNonNegativeDecimal(rawValue, label) {
  if (typeof rawValue === 'boolean' || rawValue === null || rawValue === undefined || rawValue === '') {
    throw new AppError(`${label} باید عدد نامنفی باشد.`, 400, 'VALIDATION_ERROR');
  }
  const normalized =
    typeof rawValue === 'number' ? String(rawValue) : normalizeDigits(rawValue).trim();
  const num = Number(normalized);
  if (!Number.isFinite(num) || num < 0) {
    throw new AppError(`${label} باید عدد نامنفی باشد.`, 400, 'VALIDATION_ERROR');
  }
  const rounded = Math.round(num * 100) / 100;
  if (rounded > 9999999999.99) {
    throw new AppError(`${label} خارج از محدوده مجاز است.`, 400, 'VALIDATION_ERROR');
  }
  return rounded;
}

function parsePositiveDecimal(rawValue, label) {
  const value = parseNonNegativeDecimal(rawValue, label);
  if (value <= 0) {
    throw new AppError(`${label} باید بزرگ‌تر از صفر باشد.`, 400, 'VALIDATION_ERROR');
  }
  return value;
}

function parseRequiredString(rawValue, label, maxLen) {
  if (typeof rawValue !== 'string') {
    throw new AppError(`${label} الزامی است.`, 400, 'VALIDATION_ERROR');
  }
  const trimmed = rawValue.trim();
  if (trimmed.length === 0 || trimmed.length > maxLen) {
    throw new AppError(`${label} باید بین ۱ تا ${maxLen} کاراکتر باشد.`, 400, 'VALIDATION_ERROR');
  }
  return trimmed;
}

function formatItem(row) {
  const currentStock = Number(row.stock_qty);
  const minStock = Number(row.min_stock);
  return {
    id: row.id,
    name: row.name,
    unit: row.unit,
    current_stock: currentStock,
    min_stock: minStock,
    is_low_stock: Boolean(row.is_active) && currentStock <= minStock,
    is_active: Boolean(row.is_active),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function formatTransaction(row) {
  return {
    id: row.id,
    item_id: row.item_id,
    item_name: row.item_name_snapshot,
    unit: row.unit_snapshot,
    transaction_type: row.tx_type,
    quantity: Number(row.quantity),
    tx_date_jalali: row.tx_date_jalali,
    description: row.description || null,
    created_by: row.created_by || null,
    created_at: row.created_at,
  };
}

/**
 * GET /api/inventory?low_stock=true
 * لیست کالاهای فعال انبار با فیلتر اختیاری کمبود موجودی
 */
export async function listInventory(req, res, next) {
  try {
    const lowStockOnly = req.query?.low_stock === 'true';

    const sql = lowStockOnly
      ? `SELECT * FROM inventory_items
         WHERE is_active = TRUE AND stock_qty <= min_stock
         ORDER BY name ASC`
      : `SELECT * FROM inventory_items
         WHERE is_active = TRUE
         ORDER BY name ASC`;

    const { rows } = await query(sql);
    return res.status(200).json(rows.map(formatItem));
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/inventory
 * افزودن کالای جدید به انبار (ADMIN)
 */
export async function createInventoryItem(req, res, next) {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const name = parseRequiredString(body.name, 'نام کالا', 120);
    const unit = parseRequiredString(body.unit, 'واحد اندازه‌گیری', 32);
    const currentStock =
      body.current_stock !== undefined
        ? parseNonNegativeDecimal(body.current_stock, 'موجودی فعلی')
        : 0;
    const minStock =
      body.min_stock !== undefined
        ? parseNonNegativeDecimal(body.min_stock, 'حد هشدار موجودی')
        : 2;

    const created = await withTransaction(async (client) => {
      const { rows } = await client.query(
        `INSERT INTO inventory_items (name, unit, stock_qty, min_stock, is_active)
         VALUES ($1, $2, $3, $4, TRUE)
         RETURNING *`,
        [name, unit, currentStock, minStock]
      );

      const item = rows[0];

      await recordAuditLog({
        client,
        req,
        actorUserId: req.user.id,
        action: 'INVENTORY_ITEM_CREATED',
        entityType: 'inventory_items',
        entityId: item.id,
        afterJson: {
          name: item.name,
          unit: item.unit,
          current_stock: Number(item.stock_qty),
          min_stock: Number(item.min_stock),
        },
      });

      return formatItem(item);
    });

    return res.status(201).json(created);
  } catch (err) {
    return next(err);
  }
}

/**
 * PUT /api/inventory/:id
 * ویرایش مشخصات یا موجودی کالا (ADMIN)
 */
export async function updateInventoryItem(req, res, next) {
  try {
    const itemId = parseUuid(req.params.id);
    const body = req.body && typeof req.body === 'object' ? req.body : {};

    const hasName = Object.hasOwn(body, 'name');
    const hasUnit = Object.hasOwn(body, 'unit');
    const hasStock = Object.hasOwn(body, 'current_stock');
    const hasMin = Object.hasOwn(body, 'min_stock');
    const hasActive = Object.hasOwn(body, 'is_active');

    if (!hasName && !hasUnit && !hasStock && !hasMin && !hasActive) {
      throw new AppError('حداقل یک فیلد برای ویرایش کالا ارسال کنید.', 400, 'VALIDATION_ERROR');
    }

    const nextName = hasName ? parseRequiredString(body.name, 'نام کالا', 120) : null;
    const nextUnit = hasUnit ? parseRequiredString(body.unit, 'واحد اندازه‌گیری', 32) : null;
    const nextStock = hasStock
      ? parseNonNegativeDecimal(body.current_stock, 'موجودی فعلی')
      : null;
    const nextMin = hasMin ? parseNonNegativeDecimal(body.min_stock, 'حد هشدار موجودی') : null;
    const nextActive = hasActive ? Boolean(body.is_active) : null;

    const updated = await withTransaction(async (client) => {
      const { rows: existingRows } = await client.query(
        `SELECT * FROM inventory_items WHERE id = $1 FOR UPDATE`,
        [itemId]
      );

      if (existingRows.length === 0) {
        throw new AppError('کالای مورد نظر در انبار یافت نشد.', 404, 'NOT_FOUND');
      }

      const current = existingRows[0];

      const { rows } = await client.query(
        `UPDATE inventory_items
         SET name = $1,
             unit = $2,
             stock_qty = $3,
             min_stock = $4,
             is_active = $5
         WHERE id = $6
         RETURNING *`,
        [
          hasName ? nextName : current.name,
          hasUnit ? nextUnit : current.unit,
          hasStock ? nextStock : current.stock_qty,
          hasMin ? nextMin : current.min_stock,
          hasActive ? nextActive : current.is_active,
          itemId,
        ]
      );

      const item = rows[0];

      await recordAuditLog({
        client,
        req,
        actorUserId: req.user.id,
        action: 'INVENTORY_ITEM_UPDATED',
        entityType: 'inventory_items',
        entityId: item.id,
        beforeJson: {
          name: current.name,
          unit: current.unit,
          current_stock: Number(current.stock_qty),
          min_stock: Number(current.min_stock),
          is_active: Boolean(current.is_active),
        },
        afterJson: {
          name: item.name,
          unit: item.unit,
          current_stock: Number(item.stock_qty),
          min_stock: Number(item.min_stock),
          is_active: Boolean(item.is_active),
        },
      });

      return formatItem(item);
    });

    return res.status(200).json(updated);
  } catch (err) {
    return next(err);
  }
}

/**
 * DELETE /api/inventory/:id
 * حذف نرم کالا (is_active = FALSE) — فقط ADMIN
 */
export async function deleteInventoryItem(req, res, next) {
  try {
    const itemId = parseUuid(req.params.id);

    const removed = await withTransaction(async (client) => {
      const { rows: existingRows } = await client.query(
        `SELECT * FROM inventory_items WHERE id = $1 FOR UPDATE`,
        [itemId]
      );

      if (existingRows.length === 0) {
        throw new AppError('کالای مورد نظر در انبار یافت نشد.', 404, 'NOT_FOUND');
      }

      const current = existingRows[0];

      const { rows } = await client.query(
        `UPDATE inventory_items
         SET is_active = FALSE
         WHERE id = $1
         RETURNING *`,
        [itemId]
      );

      await recordAuditLog({
        client,
        req,
        actorUserId: req.user.id,
        action: 'INVENTORY_ITEM_DELETED',
        entityType: 'inventory_items',
        entityId: itemId,
        beforeJson: { name: current.name, is_active: Boolean(current.is_active) },
        afterJson: { name: current.name, is_active: false },
      });

      return formatItem(rows[0]);
    });

    return res.status(200).json({
      message: 'کالا با موفقیت غیرفعال/حذف شد.',
      item: removed,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/inventory/transactions
 * ثبت تراکنش ورود/خروج انبار و به‌روزرسانی اتمیک موجودی کالا (با جلوگیری از موجودی منفی)
 */
export async function createInventoryTransaction(req, res, next) {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const itemId = parseUuid(body.item_id, 'شناسه کالا');

    const rawTxType = typeof body.transaction_type === 'string'
      ? body.transaction_type.trim().toLowerCase()
      : '';
    if (!VALID_TX_TYPES.has(rawTxType)) {
      throw new AppError(
        'نوع تراکنش (transaction_type) نامعتبر است. مقادیر مجاز: in یا out',
        400,
        'VALIDATION_ERROR'
      );
    }

    const quantity = parsePositiveDecimal(body.quantity, 'مقدار تراکنش');
    const description =
      typeof body.description === 'string' && body.description.trim().length > 0
        ? body.description.trim().slice(0, 1000)
        : null;
    const referenceType =
      typeof body.reference_type === 'string' && body.reference_type.trim().length > 0
        ? body.reference_type.trim().slice(0, 64)
        : null;
    const referenceId =
      body.reference_id !== undefined && body.reference_id !== null && String(body.reference_id).trim() !== ''
        ? String(body.reference_id).trim().slice(0, 64)
        : null;

    const txDateJalali = getTodayJalali();

    const result = await withTransaction(async (client) => {
      const { rows: itemRows } = await client.query(
        `SELECT * FROM inventory_items WHERE id = $1 AND is_active = TRUE FOR UPDATE`,
        [itemId]
      );

      if (itemRows.length === 0) {
        throw new AppError('کالای مورد نظر یافت نشد یا غیرفعال است.', 404, 'NOT_FOUND');
      }

      const item = itemRows[0];
      const previousStock = Number(item.stock_qty);
      const nextStock =
        rawTxType === 'in'
          ? Math.round((previousStock + quantity) * 100) / 100
          : Math.round((previousStock - quantity) * 100) / 100;

      if (nextStock < 0) {
        throw new AppError(
          'موجودی انبار برای ثبت این مقدار خروج کافی نیست.',
          409,
          'INSUFFICIENT_STOCK'
        );
      }

      const { rows: updatedItemRows } = await client.query(
        `UPDATE inventory_items
         SET stock_qty = $1
         WHERE id = $2
         RETURNING *`,
        [nextStock, itemId]
      );

      const { rows: txRows } = await client.query(
        `INSERT INTO inventory_transactions (
           item_id, item_name_snapshot, unit_snapshot,
           tx_type, quantity, tx_date_jalali, description, created_by
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING *`,
        [
          item.id,
          item.name,
          item.unit,
          rawTxType,
          quantity,
          txDateJalali,
          description,
          req.user.id,
        ]
      );

      const tx = txRows[0];
      const updatedItem = updatedItemRows[0];

      await recordAuditLog({
        client,
        req,
        actorUserId: req.user.id,
        action: 'INVENTORY_TRANSACTION_CREATED',
        entityType: 'inventory_transactions',
        entityId: tx.id,
        beforeJson: { item_id: item.id, current_stock: previousStock },
        afterJson: {
          item_id: item.id,
          transaction_type: rawTxType,
          quantity,
          current_stock: Number(updatedItem.stock_qty),
          reference_type: referenceType,
          reference_id: referenceId,
        },
      });

      return {
        transaction: {
          ...formatTransaction(tx),
          reference_type: referenceType,
          reference_id: referenceId,
        },
        item: formatItem(updatedItem),
      };
    });

    return res.status(201).json(result);
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/inventory/:id/transactions
 * لیست تراکنش‌های ورود و خروج یک کالای مشخص
 */
export async function listItemTransactions(req, res, next) {
  try {
    const itemId = parseUuid(req.params.id, 'شناسه کالا');

    const { rows: itemRows } = await query(
      `SELECT id FROM inventory_items WHERE id = $1 LIMIT 1`,
      [itemId]
    );

    if (itemRows.length === 0) {
      throw new AppError('کالای مورد نظر در انبار یافت نشد.', 404, 'NOT_FOUND');
    }

    const { rows } = await query(
      `SELECT * FROM inventory_transactions
       WHERE item_id = $1
       ORDER BY created_at DESC`,
      [itemId]
    );

    return res.status(200).json(rows.map(formatTransaction));
  } catch (err) {
    return next(err);
  }
}
