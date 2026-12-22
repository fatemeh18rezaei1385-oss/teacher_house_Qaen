import { query, withTransaction } from '../db.js';
import { AppError } from '../middleware/errorHandler.js';
import { recordAuditLog } from '../utils/audit.js';
import { normalizeDigits } from '../utils/normalizeDigits.js';

const VALID_STATUSES = new Set(['empty', 'occupied', 'cleaning']);

const SUITE_SELECT_SQL = `
  SELECT
    id,
    name,
    beds,
    bath_location,
    category,
    description,
    is_vip,
    status,
    free_rate,
    cultural_rate,
    updated_at
  FROM suites
`;

function parseSuiteId(rawId) {
  const normalized = normalizeDigits(rawId).trim();
  if (!/^\d+$/.test(normalized)) {
    throw new AppError('شناسه سوئیت نامعتبر است.', 400, 'VALIDATION_ERROR');
  }
  const id = Number.parseInt(normalized, 10);
  if (!Number.isSafeInteger(id) || id < 1) {
    throw new AppError('شناسه سوئیت نامعتبر است.', 400, 'VALIDATION_ERROR');
  }
  return id;
}

function parsePositiveInteger(value, fieldLabel) {
  if (typeof value === 'boolean' || value === null || value === undefined || value === '') {
    throw new AppError(`${fieldLabel} باید عدد صحیح مثبت باشد.`, 400, 'VALIDATION_ERROR');
  }
  const normalized = typeof value === 'number' ? String(value) : normalizeDigits(value).trim();
  if (!/^\d+$/.test(normalized)) {
    throw new AppError(`${fieldLabel} باید عدد صحیح مثبت باشد.`, 400, 'VALIDATION_ERROR');
  }
  const num = Number(normalized);
  if (!Number.isSafeInteger(num) || num <= 0) {
    throw new AppError(`${fieldLabel} باید عدد صحیح مثبت باشد.`, 400, 'VALIDATION_ERROR');
  }
  return num;
}

function parseNonNegativeInteger(value, fieldLabel) {
  if (typeof value === 'boolean' || value === null || value === undefined || value === '') {
    throw new AppError(`${fieldLabel} باید عدد صحیح نامنفی باشد.`, 400, 'VALIDATION_ERROR');
  }
  const normalized = typeof value === 'number' ? String(value) : normalizeDigits(value).trim();
  if (!/^\d+$/.test(normalized)) {
    throw new AppError(`${fieldLabel} باید عدد صحیح نامنفی باشد.`, 400, 'VALIDATION_ERROR');
  }
  const num = Number(normalized);
  if (!Number.isSafeInteger(num) || num < 0) {
    throw new AppError(`${fieldLabel} باید عدد صحیح نامنفی باشد.`, 400, 'VALIDATION_ERROR');
  }
  return num;
}

function buildSuiteType(row) {
  const bathLabel = row.bath_location === 'outside' ? 'بیرون' : 'داخل';
  const vipSuffix = row.is_vip ? ' (VIP)' : '';
  return `${row.beds} خوابه ${bathLabel}${vipSuffix}`;
}

function formatSuite(row) {
  const basePrice = Number(row.free_rate);
  const culturalPrice = Number(row.cultural_rate);
  return {
    id: row.id,
    suite_number: row.id,
    name: row.name,
    suite_type: buildSuiteType(row),
    capacity: row.beds,
    bath_location: row.bath_location,
    is_vip: row.is_vip,
    base_price: basePrice,
    cultural_price: culturalPrice,
    cultural_discount: basePrice - culturalPrice,
    category: row.category,
    description: row.description,
    status: row.status,
    updated_at: row.updated_at,
  };
}

/**
 * GET /api/suites
 * دریافت لیست تمام سوئیت‌ها با فیلتر اختیاری ?status=empty|occupied|cleaning
 */
export async function listSuites(req, res, next) {
  try {
    const rawStatus = req.query?.status;
    let statusFilter = null;

    if (rawStatus !== undefined) {
      if (typeof rawStatus !== 'string' || !VALID_STATUSES.has(rawStatus.trim())) {
        throw new AppError(
          'مقدار status نامعتبر است. مقادیر مجاز: empty، occupied، cleaning',
          400,
          'VALIDATION_ERROR'
        );
      }
      statusFilter = rawStatus.trim();
    }

    const { rows } = statusFilter
      ? await query(`${SUITE_SELECT_SQL} WHERE status = $1 ORDER BY id ASC`, [statusFilter])
      : await query(`${SUITE_SELECT_SQL} ORDER BY id ASC`);

    return res.status(200).json(rows.map(formatSuite));
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/suites/:id
 * دریافت جزئیات یک سوئیت
 */
export async function getSuiteById(req, res, next) {
  try {
    const suiteId = parseSuiteId(req.params.id);
    const { rows } = await query(`${SUITE_SELECT_SQL} WHERE id = $1 LIMIT 1`, [suiteId]);

    if (rows.length === 0) {
      throw new AppError('سوئیت مورد نظر یافت نشد.', 404, 'NOT_FOUND');
    }

    return res.status(200).json(formatSuite(rows[0]));
  } catch (err) {
    return next(err);
  }
}

/**
 * PUT /api/suites/:id/status
 * تغییر وضعیت سوئیت: ADMIN آزاد، RECEPTION فقط cleaning -> empty
 */
export async function updateSuiteStatus(req, res, next) {
  try {
    const suiteId = parseSuiteId(req.params.id);
    const rawStatus = req.body?.status;

    if (typeof rawStatus !== 'string' || !VALID_STATUSES.has(rawStatus.trim())) {
      throw new AppError(
        'مقدار status نامعتبر است. مقادیر مجاز: empty، occupied، cleaning',
        400,
        'VALIDATION_ERROR'
      );
    }

    const nextStatus = rawStatus.trim();

    const result = await withTransaction(async (client) => {
      const { rows: existingRows } = await client.query(
        `${SUITE_SELECT_SQL} WHERE id = $1 FOR UPDATE`,
        [suiteId]
      );

      if (existingRows.length === 0) {
        throw new AppError('سوئیت مورد نظر یافت نشد.', 404, 'NOT_FOUND');
      }

      const currentSuite = existingRows[0];

      if (req.user.role === 'RECEPTION') {
        const isAllowedReceptionTransition =
          currentSuite.status === 'cleaning' && nextStatus === 'empty';

        if (!isAllowedReceptionTransition) {
          await recordAuditLog({
            req,
            actorUserId: req.user.id,
            action: 'ACCESS_DENIED',
            entityType: 'suites',
            entityId: suiteId,
            beforeJson: { status: currentSuite.status },
            afterJson: { requested_status: nextStatus, role: req.user.role },
          });

          throw new AppError(
            'نقش پذیرش فقط مجاز به تغییر وضعیت از در حال نظافت (cleaning) به خالی (empty) است.',
            403,
            'FORBIDDEN'
          );
        }
      }

      const { rows: updatedRows } = await client.query(
        `UPDATE suites
         SET status = $1
         WHERE id = $2
         RETURNING id, name, beds, bath_location, category, description, is_vip, status, free_rate, cultural_rate, updated_at`,
        [nextStatus, suiteId]
      );

      const updatedSuite = updatedRows[0];

      await recordAuditLog({
        client,
        req,
        actorUserId: req.user.id,
        action: 'SUITE_STATUS_UPDATED',
        entityType: 'suites',
        entityId: suiteId,
        beforeJson: { status: currentSuite.status },
        afterJson: { status: updatedSuite.status },
      });

      return formatSuite(updatedSuite);
    });

    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/suites/:id/end-cleaning
 * پایان نظافت سوئیت و تغییر وضعیت از cleaning به empty
 */
export async function endSuiteCleaning(req, res, next) {
  try {
    const suiteId = parseSuiteId(req.params.id);

    const result = await withTransaction(async (client) => {
      const { rows: existingRows } = await client.query(
        `${SUITE_SELECT_SQL} WHERE id = $1 FOR UPDATE`,
        [suiteId]
      );

      if (existingRows.length === 0) {
        throw new AppError('سوئیت مورد نظر یافت نشد.', 404, 'NOT_FOUND');
      }

      const currentSuite = existingRows[0];

      if (currentSuite.status !== 'cleaning') {
        throw new AppError(
          'فقط سوئیت‌های در وضعیت نظافت (cleaning) قابل انتقال به خالی (empty) هستند.',
          409,
          'INVALID_STATE_TRANSITION'
        );
      }

      const { rows: updatedRows } = await client.query(
        `UPDATE suites
         SET status = 'empty'
         WHERE id = $1
         RETURNING id, name, beds, bath_location, category, description, is_vip, status, free_rate, cultural_rate, updated_at`,
        [suiteId]
      );

      const updatedSuite = updatedRows[0];

      await recordAuditLog({
        client,
        req,
        actorUserId: req.user.id,
        action: 'SUITE_CLEANING_ENDED',
        entityType: 'suites',
        entityId: suiteId,
        beforeJson: { status: currentSuite.status },
        afterJson: { status: updatedSuite.status },
      });

      return formatSuite(updatedSuite);
    });

    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

/**
 * PUT /api/suites/:id
 * ویرایش قیمت‌ها و دسته‌بندی سوئیت (فقط ADMIN)
 */
export async function updateSuite(req, res, next) {
  try {
    const suiteId = parseSuiteId(req.params.id);
    const body = req.body && typeof req.body === 'object' ? req.body : {};

    const hasBasePrice = Object.hasOwn(body, 'base_price');
    const hasCulturalPrice = Object.hasOwn(body, 'cultural_price');
    const hasCulturalDiscount = Object.hasOwn(body, 'cultural_discount');
    const hasCategory = Object.hasOwn(body, 'category');

    if (!hasBasePrice && !hasCulturalPrice && !hasCulturalDiscount && !hasCategory) {
      throw new AppError(
        'حداقل یکی از فیلدهای base_price، cultural_price، cultural_discount یا category باید ارسال شود.',
        400,
        'VALIDATION_ERROR'
      );
    }

    const parsedBasePrice = hasBasePrice
      ? parsePositiveInteger(body.base_price, 'قیمت پایه (base_price)')
      : null;
    const parsedCulturalPrice = hasCulturalPrice
      ? parsePositiveInteger(body.cultural_price, 'قیمت فرهنگی (cultural_price)')
      : null;
    const parsedCulturalDiscount = hasCulturalDiscount
      ? parseNonNegativeInteger(body.cultural_discount, 'تخفیف فرهنگی (cultural_discount)')
      : null;

    let parsedCategory = null;
    if (hasCategory) {
      if (typeof body.category !== 'string') {
        throw new AppError('دسته‌بندی (category) باید رشته متنی باشد.', 400, 'VALIDATION_ERROR');
      }
      parsedCategory = body.category.trim();
      if (parsedCategory.length === 0 || parsedCategory.length > 32) {
        throw new AppError(
          'دسته‌بندی (category) باید بین ۱ تا ۳۲ کاراکتر باشد.',
          400,
          'VALIDATION_ERROR'
        );
      }
    }

    const result = await withTransaction(async (client) => {
      const { rows: existingRows } = await client.query(
        `${SUITE_SELECT_SQL} WHERE id = $1 FOR UPDATE`,
        [suiteId]
      );

      if (existingRows.length === 0) {
        throw new AppError('سوئیت مورد نظر یافت نشد.', 404, 'NOT_FOUND');
      }

      const currentSuite = existingRows[0];
      const currentFreeRate = Number(currentSuite.free_rate);
      const currentCulturalRate = Number(currentSuite.cultural_rate);

      const nextFreeRate = hasBasePrice ? parsedBasePrice : currentFreeRate;
      let nextCulturalRate;

      if (hasCulturalPrice && hasCulturalDiscount) {
        if (nextFreeRate - parsedCulturalPrice !== parsedCulturalDiscount) {
          throw new AppError(
            'مقدار cultural_discount با اختلاف base_price و cultural_price همخوانی ندارد.',
            400,
            'VALIDATION_ERROR'
          );
        }
        nextCulturalRate = parsedCulturalPrice;
      } else if (hasCulturalPrice) {
        nextCulturalRate = parsedCulturalPrice;
      } else if (hasCulturalDiscount) {
        nextCulturalRate = nextFreeRate - parsedCulturalDiscount;
      } else {
        nextCulturalRate = currentCulturalRate;
      }

      if (!Number.isSafeInteger(nextCulturalRate) || nextCulturalRate <= 0) {
        throw new AppError(
          'قیمت فرهنگی نهایی باید عدد صحیح مثبت باشد.',
          400,
          'VALIDATION_ERROR'
        );
      }

      if (nextCulturalRate > nextFreeRate) {
        throw new AppError(
          'قیمت فرهنگی نمی‌تواند بیشتر از قیمت پایه (آزاد) باشد.',
          400,
          'VALIDATION_ERROR'
        );
      }

      const nextCategory = hasCategory ? parsedCategory : currentSuite.category;

      const { rows: updatedRows } = await client.query(
        `UPDATE suites
         SET free_rate = $1,
             cultural_rate = $2,
             category = $3
         WHERE id = $4
         RETURNING id, name, beds, bath_location, category, description, is_vip, status, free_rate, cultural_rate, updated_at`,
        [nextFreeRate, nextCulturalRate, nextCategory, suiteId]
      );

      const updatedSuite = updatedRows[0];

      await recordAuditLog({
        client,
        req,
        actorUserId: req.user.id,
        action: 'SUITE_UPDATED',
        entityType: 'suites',
        entityId: suiteId,
        beforeJson: {
          base_price: currentFreeRate,
          cultural_price: currentCulturalRate,
          cultural_discount: currentFreeRate - currentCulturalRate,
          category: currentSuite.category,
        },
        afterJson: {
          base_price: Number(updatedSuite.free_rate),
          cultural_price: Number(updatedSuite.cultural_rate),
          cultural_discount: Number(updatedSuite.free_rate) - Number(updatedSuite.cultural_rate),
          category: updatedSuite.category,
        },
      });

      return formatSuite(updatedSuite);
    });

    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}
