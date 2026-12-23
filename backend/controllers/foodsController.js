import crypto from 'node:crypto';
import { query, withTransaction } from '../db.js';
import { AppError } from '../middleware/errorHandler.js';
import { recordAuditLog } from '../utils/audit.js';
import { normalizeDigits } from '../utils/normalizeDigits.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function parseUuid(rawId, label = 'شناسه غذا') {
  if (typeof rawId !== 'string' || !UUID_REGEX.test(rawId.trim())) {
    throw new AppError(`${label} نامعتبر است.`, 400, 'VALIDATION_ERROR');
  }
  return rawId.trim();
}

function parsePositivePrice(value) {
  if (typeof value === 'boolean' || value === null || value === undefined || value === '') {
    throw new AppError('قیمت غذا باید عدد صحیح مثبت باشد.', 400, 'VALIDATION_ERROR');
  }
  const normalized = typeof value === 'number' ? String(value) : normalizeDigits(value).trim();
  if (!/^\d+$/.test(normalized)) {
    throw new AppError('قیمت غذا باید عدد صحیح مثبت به تومان باشد.', 400, 'VALIDATION_ERROR');
  }
  const num = Number(normalized);
  if (!Number.isSafeInteger(num) || num <= 0) {
    throw new AppError('قیمت غذا باید عدد صحیح مثبت باشد.', 400, 'VALIDATION_ERROR');
  }
  return num;
}

function normalizeSlug(rawSlug, prefix = 'food') {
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

function formatFood(row) {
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
 * GET /api/foods
 * لیست غذاهای فعال منو
 */
export async function listFoods(_req, res, next) {
  try {
    const { rows } = await query(
      `SELECT id, slug, name, price, is_active, created_at, updated_at
       FROM foods
       WHERE is_active = TRUE
       ORDER BY created_at ASC, name ASC`
    );
    return res.status(200).json(rows.map(formatFood));
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/foods
 * افزودن غذای جدید به منو (ADMIN)
 */
export async function createFood(req, res, next) {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (name.length < 2 || name.length > 120) {
      throw new AppError('نام غذا باید بین ۲ تا ۱۲۰ کاراکتر باشد.', 400, 'VALIDATION_ERROR');
    }

    const price = parsePositivePrice(body.price);
    const slug = normalizeSlug(body.slug, 'food');

    const created = await withTransaction(async (client) => {
      const { rows } = await client.query(
        `INSERT INTO foods (slug, name, price, is_active)
         VALUES ($1, $2, $3, TRUE)
         RETURNING id, slug, name, price, is_active, created_at, updated_at`,
        [slug, name, price]
      );

      const food = rows[0];

      await recordAuditLog({
        client,
        req,
        actorUserId: req.user.id,
        action: 'FOOD_CREATED',
        entityType: 'foods',
        entityId: food.id,
        afterJson: { slug: food.slug, name: food.name, price: Number(food.price) },
      });

      return formatFood(food);
    });

    return res.status(201).json(created);
  } catch (err) {
    return next(err);
  }
}

/**
 * PUT /api/foods/:id
 * ویرایش مشخصات یا قیمت غذا (ADMIN)
 */
export async function updateFood(req, res, next) {
  try {
    const foodId = parseUuid(req.params.id);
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
      throw new AppError('نام غذا باید بین ۲ تا ۱۲۰ کاراکتر باشد.', 400, 'VALIDATION_ERROR');
    }

    const nextPrice = hasPrice ? parsePositivePrice(body.price) : null;
    const nextSlug = hasSlug ? normalizeSlug(body.slug, 'food') : null;
    const nextActive = hasActive ? Boolean(body.is_active) : null;

    const updated = await withTransaction(async (client) => {
      const { rows: existingRows } = await client.query(
        `SELECT * FROM foods WHERE id = $1 FOR UPDATE`,
        [foodId]
      );

      if (existingRows.length === 0) {
        throw new AppError('غذای مورد نظر یافت نشد.', 404, 'NOT_FOUND');
      }

      const current = existingRows[0];

      const { rows: updatedRows } = await client.query(
        `UPDATE foods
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
          foodId,
        ]
      );

      const food = updatedRows[0];

      await recordAuditLog({
        client,
        req,
        actorUserId: req.user.id,
        action: 'FOOD_UPDATED',
        entityType: 'foods',
        entityId: food.id,
        beforeJson: {
          slug: current.slug,
          name: current.name,
          price: Number(current.price),
          is_active: Boolean(current.is_active),
        },
        afterJson: {
          slug: food.slug,
          name: food.name,
          price: Number(food.price),
          is_active: Boolean(food.is_active),
        },
      });

      return formatFood(food);
    });

    return res.status(200).json(updated);
  } catch (err) {
    return next(err);
  }
}

/**
 * DELETE /api/foods/:id
 * حذف نرم غذا (غیرفعال‌سازی برای حفظ سابقه سفارش‌های قبلی) — فقط ADMIN
 */
export async function deleteFood(req, res, next) {
  try {
    const foodId = parseUuid(req.params.id);

    const removed = await withTransaction(async (client) => {
      const { rows: existingRows } = await client.query(
        `SELECT * FROM foods WHERE id = $1 FOR UPDATE`,
        [foodId]
      );

      if (existingRows.length === 0) {
        throw new AppError('غذای مورد نظر یافت نشد.', 404, 'NOT_FOUND');
      }

      const current = existingRows[0];

      const { rows: updatedRows } = await client.query(
        `UPDATE foods
         SET is_active = FALSE
         WHERE id = $1
         RETURNING id, slug, name, price, is_active, created_at, updated_at`,
        [foodId]
      );

      await recordAuditLog({
        client,
        req,
        actorUserId: req.user.id,
        action: 'FOOD_DELETED',
        entityType: 'foods',
        entityId: foodId,
        beforeJson: { name: current.name, is_active: Boolean(current.is_active) },
        afterJson: { name: current.name, is_active: false },
      });

      return formatFood(updatedRows[0]);
    });

    return res.status(200).json({
      message: 'غذا با موفقیت غیرفعال/حذف شد.',
      food: removed,
    });
  } catch (err) {
    return next(err);
  }
}
