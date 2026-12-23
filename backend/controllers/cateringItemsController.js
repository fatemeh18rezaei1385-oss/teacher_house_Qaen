import crypto from 'node:crypto';
import { query, withTransaction } from '../db.js';
import { AppError } from '../middleware/errorHandler.js';
import { recordAuditLog } from '../utils/audit.js';
import { normalizeDigits } from '../utils/normalizeDigits.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function parseUuid(rawId, label = 'شناسه نوشیدنی') {
  if (typeof rawId !== 'string' || !UUID_REGEX.test(rawId.trim())) {
    throw new AppError(`${label} نامعتبر است.`, 400, 'VALIDATION_ERROR');
  }
  return rawId.trim();
}

function parsePositivePrice(value) {
  if (typeof value === 'boolean' || value === null || value === undefined || value === '') {
    throw new AppError('قیمت آیتم باید عدد صحیح مثبت باشد.', 400, 'VALIDATION_ERROR');
  }
  const normalized = typeof value === 'number' ? String(value) : normalizeDigits(value).trim();
  if (!/^\d+$/.test(normalized)) {
    throw new AppError('قیمت آیتم باید عدد صحیح مثبت به تومان باشد.', 400, 'VALIDATION_ERROR');
  }
  const num = Number(normalized);
  if (!Number.isSafeInteger(num) || num <= 0) {
    throw new AppError('قیمت آیتم باید عدد صحیح مثبت باشد.', 400, 'VALIDATION_ERROR');
  }
  return num;
}

function normalizeSlug(rawSlug, prefix = 'drink') {
  if (typeof rawSlug === 'string' && rawSlug.trim().length > 0) {
    const cleaned = rawSlug
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 64);
    if (cleaned.length >= 2) {
      return cleaned;
    }
  }
  return `${prefix}-${crypto.randomBytes(4).toString('hex')}`;
}

function formatCateringItem(row) {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    price: Number(row.price),
    is_active: Boolean(row.is_active),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

/**
 * GET /api/catering-items
 * لیست نوشیدنی‌ها و اقلام پذیرایی فعال
 */
export async function listCateringItems(_req, res, next) {
  try {
    const { rows } = await query(
      `SELECT id, slug, name, price, is_active, created_at, updated_at
       FROM catering_items
       WHERE is_active = TRUE
       ORDER BY created_at ASC, name ASC`
    );
    return res.status(200).json(rows.map(formatCateringItem));
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/catering-items
 * افزودن نوشیدنی/آیتم پذیرایی جدید (ADMIN)
 */
export async function createCateringItem(req, res, next) {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (name.length < 2 || name.length > 120) {
      throw new AppError('نام آیتم باید بین ۲ تا ۱۲۰ کاراکتر باشد.', 400, 'VALIDATION_ERROR');
    }

    const price = parsePositivePrice(body.price);
    const slug = normalizeSlug(body.slug, 'drink');

    const created = await withTransaction(async (client) => {
      const { rows } = await client.query(
        `INSERT INTO catering_items (slug, name, price, is_active)
         VALUES ($1, $2, $3, TRUE)
         RETURNING id, slug, name, price, is_active, created_at, updated_at`,
        [slug, name, price]
      );

      const item = rows[0];

      await recordAuditLog({
        client,
        req,
        actorUserId: req.user.id,
        action: 'CATERING_ITEM_CREATED',
        entityType: 'catering_items',
        entityId: item.id,
        afterJson: { slug: item.slug, name: item.name, price: Number(item.price) },
      });

      return formatCateringItem(item);
    });

    return res.status(201).json(created);
  } catch (err) {
    return next(err);
  }
}

/**
 * PUT /api/catering-items/:id
 * ویرایش نوشیدنی/آیتم پذیرایی (ADMIN)
 */
export async function updateCateringItem(req, res, next) {
  try {
    const itemId = parseUuid(req.params.id);
    const body = req.body && typeof req.body === 'object' ? req.body : {};

    const hasName = Object.hasOwn(body, 'name');
    const hasPrice = Object.hasOwn(body, 'price');
    const hasSlug = Object.hasOwn(body, 'slug');
    const hasActive = Object.hasOwn(body, 'is_active');

    if (!hasName && !hasPrice && !hasSlug && !hasActive) {
      throw new AppError('حداقل یک فیلد برای ویرایش ارسال کنید.', 400, 'VALIDATION_ERROR');
    }

    const nextName = hasName ? (typeof body.name === 'string' ? body.name.trim() : '') : null;
    if (hasName && (nextName.length < 2 || nextName.length > 120)) {
      throw new AppError('نام آیتم باید بین ۲ تا ۱۲۰ کاراکتر باشد.', 400, 'VALIDATION_ERROR');
    }

    const nextPrice = hasPrice ? parsePositivePrice(body.price) : null;
    const nextSlug = hasSlug ? normalizeSlug(body.slug, 'drink') : null;
    const nextActive = hasActive ? Boolean(body.is_active) : null;

    const updated = await withTransaction(async (client) => {
      const { rows: existingRows } = await client.query(
        `SELECT * FROM catering_items WHERE id = $1 FOR UPDATE`,
        [itemId]
      );

      if (existingRows.length === 0) {
        throw new AppError('آیتم مورد نظر یافت نشد.', 404, 'NOT_FOUND');
      }

      const current = existingRows[0];

      const { rows: updatedRows } = await client.query(
        `UPDATE catering_items
         SET slug = $1,
             name = $2,
             price = $3,
             is_active = $4
         WHERE id = $5
         RETURNING id, slug, name, price, is_active, created_at, updated_at`,
        [
          hasSlug ? nextSlug : current.slug,
          hasName ? nextName : current.name,
          hasPrice ? nextPrice : current.price,
          hasActive ? nextActive : current.is_active,
          itemId,
        ]
      );

      const item = updatedRows[0];

      await recordAuditLog({
        client,
        req,
        actorUserId: req.user.id,
        action: 'CATERING_ITEM_UPDATED',
        entityType: 'catering_items',
        entityId: item.id,
        beforeJson: {
          slug: current.slug,
          name: current.name,
          price: Number(current.price),
          is_active: Boolean(current.is_active),
        },
        afterJson: {
          slug: item.slug,
          name: item.name,
          price: Number(item.price),
          is_active: Boolean(item.is_active),
        },
      });

      return formatCateringItem(item);
    });

    return res.status(200).json(updated);
  } catch (err) {
    return next(err);
  }
}

/**
 * DELETE /api/catering-items/:id
 * حذف نرم نوشیدنی/آیتم پذیرایی (ADMIN)
 */
export async function deleteCateringItem(req, res, next) {
  try {
    const itemId = parseUuid(req.params.id);

    const removed = await withTransaction(async (client) => {
      const { rows: existingRows } = await client.query(
        `SELECT * FROM catering_items WHERE id = $1 FOR UPDATE`,
        [itemId]
      );

      if (existingRows.length === 0) {
        throw new AppError('آیتم مورد نظر یافت نشد.', 404, 'NOT_FOUND');
      }

      const current = existingRows[0];

      const { rows: updatedRows } = await client.query(
        `UPDATE catering_items
         SET is_active = FALSE
         WHERE id = $1
         RETURNING id, slug, name, price, is_active, created_at, updated_at`,
        [itemId]
      );

      await recordAuditLog({
        client,
        req,
        actorUserId: req.user.id,
        action: 'CATERING_ITEM_DELETED',
        entityType: 'catering_items',
        entityId: itemId,
        beforeJson: { name: current.name, is_active: Boolean(current.is_active) },
        afterJson: { name: current.name, is_active: false },
      });

      return formatCateringItem(updatedRows[0]);
    });

    return res.status(200).json({
      message: 'آیتم پذیرایی با موفقیت غیرفعال/حذف شد.',
      item: removed,
    });
  } catch (err) {
    return next(err);
  }
}
