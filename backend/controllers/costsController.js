import { query, withTransaction } from '../db.js';
import { AppError } from '../middleware/errorHandler.js';
import { recordAuditLog } from '../utils/audit.js';
import { parseReservationDate } from '../utils/jalaliDate.js';
import { normalizeDigits } from '../utils/normalizeDigits.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const COST_TYPE_LABELS = Object.freeze({
  bills: 'قبوض',
  salary: 'حقوق پرسنل',
  repairs: 'تعمیرات',
  waste: 'ضایعات و حمل',
  insurance: 'بیمه',
  consumables: 'لوازم مصرفی',
  other: 'سایر',
});

const VALID_COST_TYPES = new Set(Object.keys(COST_TYPE_LABELS));

function parseUuid(rawId) {
  if (typeof rawId !== 'string' || !UUID_REGEX.test(rawId.trim())) {
    throw new AppError('شناسه هزینه نامعتبر است.', 400, 'VALIDATION_ERROR');
  }
  return rawId.trim();
}

function parseCostType(rawType) {
  if (typeof rawType !== 'string') {
    throw new AppError(
      'نوع هزینه (cost_type) نامعتبر است. مقادیر مجاز: bills، salary، repairs، waste، insurance، consumables، other',
      400,
      'VALIDATION_ERROR'
    );
  }
  const normalized = rawType.trim().toLowerCase();
  if (!VALID_COST_TYPES.has(normalized)) {
    throw new AppError(
      'نوع هزینه (cost_type) نامعتبر است. مقادیر مجاز: bills، salary، repairs، waste، insurance، consumables، other',
      400,
      'VALIDATION_ERROR'
    );
  }
  return normalized;
}

function parsePositiveAmount(rawValue) {
  if (typeof rawValue === 'boolean' || rawValue === null || rawValue === undefined || rawValue === '') {
    throw new AppError('مبلغ هزینه باید عدد صحیح مثبت باشد.', 400, 'VALIDATION_ERROR');
  }
  const normalized =
    typeof rawValue === 'number' ? String(rawValue) : normalizeDigits(rawValue).trim();
  if (!/^\d+$/.test(normalized)) {
    throw new AppError('مبلغ هزینه باید عدد صحیح مثبت به تومان باشد.', 400, 'VALIDATION_ERROR');
  }
  const amount = Number(normalized);
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new AppError('مبلغ هزینه باید عدد صحیح مثبت باشد.', 400, 'VALIDATION_ERROR');
  }
  return amount;
}

function parseDescription(rawDesc) {
  if (typeof rawDesc !== 'string') {
    throw new AppError('توضیحات هزینه الزامی است.', 400, 'VALIDATION_ERROR');
  }
  const desc = rawDesc.trim();
  if (desc.length === 0 || desc.length > 1000) {
    throw new AppError('توضیحات هزینه باید بین ۱ تا ۱۰۰۰ کاراکتر باشد.', 400, 'VALIDATION_ERROR');
  }
  return desc;
}

function formatDateOnly(val) {
  if (!val) return null;
  if (typeof val === 'string') return val.slice(0, 10);
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  return String(val);
}

function formatCost(row) {
  return {
    id: row.id,
    cost_type: row.cost_type,
    cost_type_label: COST_TYPE_LABELS[row.cost_type] || row.cost_type,
    amount: Number(row.amount),
    cost_date: row.cost_date_jalali,
    cost_date_gregorian: formatDateOnly(row.cost_date_gregorian),
    description: row.description,
    created_by: row.created_by || null,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

/**
 * GET /api/costs?from=...&to=...&type=...
 * لیست هزینه‌های فعال همراه با جمع کل (فقط رکوردهای حذف‌نشده)
 */
export async function listCosts(req, res, next) {
  try {
    const conditions = ['deleted_at IS NULL'];
    const params = [];

    let fromParsed = null;
    let toParsed = null;

    if (req.query?.from !== undefined) {
      fromParsed = parseReservationDate(req.query.from);
      if (!fromParsed) {
        throw new AppError(
          'فرمت from نامعتبر است. از YYYY/MM/DD (شمسی) یا YYYY-MM-DD (میلادی) استفاده کنید.',
          400,
          'VALIDATION_ERROR'
        );
      }
      params.push(fromParsed.gregorian);
      conditions.push(`cost_date_gregorian >= $${params.length}::date`);
    }

    if (req.query?.to !== undefined) {
      toParsed = parseReservationDate(req.query.to);
      if (!toParsed) {
        throw new AppError(
          'فرمت to نامعتبر است. از YYYY/MM/DD (شمسی) یا YYYY-MM-DD (میلادی) استفاده کنید.',
          400,
          'VALIDATION_ERROR'
        );
      }
      params.push(toParsed.gregorian);
      conditions.push(`cost_date_gregorian <= $${params.length}::date`);
    }

    if (fromParsed && toParsed && fromParsed.jdn > toParsed.jdn) {
      throw new AppError('تاریخ شروع (from) نمی‌تواند بعد از تاریخ پایان (to) باشد.', 400, 'VALIDATION_ERROR');
    }

    if (req.query?.type !== undefined) {
      const costType = parseCostType(req.query.type);
      params.push(costType);
      conditions.push(`cost_type = $${params.length}`);
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;

    const [itemsResult, totalResult] = await Promise.all([
      query(
        `SELECT * FROM costs ${whereClause} ORDER BY cost_date_gregorian DESC, created_at DESC`,
        params
      ),
      query(
        `SELECT COALESCE(SUM(amount), 0) AS total_amount FROM costs ${whereClause}`,
        params
      ),
    ]);

    const items = itemsResult.rows.map(formatCost);
    const totalAmount = Number(totalResult.rows[0]?.total_amount || 0);

    return res.status(200).json({
      items,
      count: items.length,
      total_amount: totalAmount,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/costs
 * ثبت هزینه جدید با ثبت لاگ در audit_logs
 */
export async function createCost(req, res, next) {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const costType = parseCostType(body.cost_type);
    const amount = parsePositiveAmount(body.amount);
    const description = parseDescription(body.description);

    const parsedDate = parseReservationDate(body.cost_date);
    if (!parsedDate) {
      throw new AppError(
        'تاریخ هزینه (cost_date) نامعتبر است. از YYYY/MM/DD (شمسی) یا YYYY-MM-DD (میلادی) استفاده کنید.',
        400,
        'VALIDATION_ERROR'
      );
    }

    const created = await withTransaction(async (client) => {
      const { rows } = await client.query(
        `INSERT INTO costs (
           cost_type, description, amount, cost_date_jalali, cost_date_gregorian, created_by
         )
         VALUES ($1, $2, $3, $4, $5::date, $6)
         RETURNING *`,
        [costType, description, amount, parsedDate.jalali, parsedDate.gregorian, req.user.id]
      );

      const cost = rows[0];

      await recordAuditLog({
        client,
        req,
        actorUserId: req.user.id,
        action: 'COST_CREATED',
        entityType: 'costs',
        entityId: cost.id,
        afterJson: {
          cost_type: cost.cost_type,
          amount: Number(cost.amount),
          cost_date: cost.cost_date_jalali,
        },
      });

      return formatCost(cost);
    });

    return res.status(201).json(created);
  } catch (err) {
    return next(err);
  }
}

/**
 * PUT /api/costs/:id
 * ویرایش هزینه (فقط ADMIN)
 */
export async function updateCost(req, res, next) {
  try {
    const costId = parseUuid(req.params.id);
    const body = req.body && typeof req.body === 'object' ? req.body : {};

    const hasType = Object.hasOwn(body, 'cost_type');
    const hasAmount = Object.hasOwn(body, 'amount');
    const hasDate = Object.hasOwn(body, 'cost_date');
    const hasDesc = Object.hasOwn(body, 'description');

    if (!hasType && !hasAmount && !hasDate && !hasDesc) {
      throw new AppError('حداقل یک فیلد برای ویرایش هزینه ارسال کنید.', 400, 'VALIDATION_ERROR');
    }

    const parsedType = hasType ? parseCostType(body.cost_type) : null;
    const parsedAmount = hasAmount ? parsePositiveAmount(body.amount) : null;
    const parsedDesc = hasDesc ? parseDescription(body.description) : null;
    const parsedDate = hasDate ? parseReservationDate(body.cost_date) : null;

    if (hasDate && !parsedDate) {
      throw new AppError(
        'تاریخ هزینه (cost_date) نامعتبر است. از YYYY/MM/DD (شمسی) یا YYYY-MM-DD (میلادی) استفاده کنید.',
        400,
        'VALIDATION_ERROR'
      );
    }

    const updated = await withTransaction(async (client) => {
      const { rows: existingRows } = await client.query(
        `SELECT * FROM costs WHERE id = $1 AND deleted_at IS NULL FOR UPDATE`,
        [costId]
      );

      if (existingRows.length === 0) {
        throw new AppError('هزینه مورد نظر یافت نشد.', 404, 'NOT_FOUND');
      }

      const current = existingRows[0];

      const { rows } = await client.query(
        `UPDATE costs
         SET cost_type = $1,
             amount = $2,
             description = $3,
             cost_date_jalali = $4,
             cost_date_gregorian = $5::date
         WHERE id = $6
         RETURNING *`,
        [
          hasType ? parsedType : current.cost_type,
          hasAmount ? parsedAmount : current.amount,
          hasDesc ? parsedDesc : current.description,
          hasDate ? parsedDate.jalali : current.cost_date_jalali,
          hasDate ? parsedDate.gregorian : formatDateOnly(current.cost_date_gregorian),
          costId,
        ]
      );

      const cost = rows[0];

      await recordAuditLog({
        client,
        req,
        actorUserId: req.user.id,
        action: 'COST_UPDATED',
        entityType: 'costs',
        entityId: cost.id,
        beforeJson: {
          cost_type: current.cost_type,
          amount: Number(current.amount),
          cost_date: current.cost_date_jalali,
          description: current.description,
        },
        afterJson: {
          cost_type: cost.cost_type,
          amount: Number(cost.amount),
          cost_date: cost.cost_date_jalali,
          description: cost.description,
        },
      });

      return formatCost(cost);
    });

    return res.status(200).json(updated);
  } catch (err) {
    return next(err);
  }
}

/**
 * DELETE /api/costs/:id
 * حذف نرم هزینه (فقط ADMIN) با ثبت لاگ در audit_logs
 */
export async function deleteCost(req, res, next) {
  try {
    const costId = parseUuid(req.params.id);

    await withTransaction(async (client) => {
      const { rows: existingRows } = await client.query(
        `SELECT * FROM costs WHERE id = $1 AND deleted_at IS NULL FOR UPDATE`,
        [costId]
      );

      if (existingRows.length === 0) {
        throw new AppError('هزینه مورد نظر یافت نشد.', 404, 'NOT_FOUND');
      }

      const current = existingRows[0];

      await client.query(`UPDATE costs SET deleted_at = NOW() WHERE id = $1`, [costId]);

      await recordAuditLog({
        client,
        req,
        actorUserId: req.user.id,
        action: 'COST_DELETED',
        entityType: 'costs',
        entityId: costId,
        beforeJson: {
          cost_type: current.cost_type,
          amount: Number(current.amount),
          cost_date: current.cost_date_jalali,
          description: current.description,
        },
      });
    });

    return res.status(200).json({ message: 'هزینه با موفقیت حذف شد.' });
  } catch (err) {
    return next(err);
  }
}
