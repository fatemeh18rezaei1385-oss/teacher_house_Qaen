import { query } from '../db.js';
import { AppError } from '../middleware/errorHandler.js';

const SETTING_KEY_REGEX = /^[a-z][a-z0-9_]{1,79}$/;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const MAX_TEXT_LENGTH = 2000;
const MAX_BULK_KEYS = 100;

export const DEFAULT_SETTINGS = [
  {
    key: 'currency',
    value: 'IRR',
    description: 'واحد پول پیش‌فرض سامانه',
  },
  {
    key: 'timezone',
    value: 'Asia/Tehran',
    description: 'منطقه زمانی سامانه',
  },
  {
    key: 'cultural_discount_percent',
    value: 10,
    description: 'درصد تخفیف فرهنگی عمومی',
  },
  {
    key: 'suite_cultural_discount',
    value: 200000,
    description: 'تخفیف فرهنگی ثابت هر شب سوئیت',
  },
  {
    key: 'ceremony_hourly_rate_wedding',
    value: 2500000,
    description: 'نرخ ساعتی سالن مراسم شادی و عزا',
  },
  {
    key: 'ceremony_hourly_rate_office',
    value: 1000000,
    description: 'نرخ ساعتی سالن برای جلسه اداری',
  },
  {
    key: 'ceremony_reception_with_food',
    value: 50000,
    description: 'هزینه پذیرایی سرانه مراسم با غذا',
  },
  {
    key: 'ceremony_reception_without_food',
    value: 30000,
    description: 'هزینه پذیرایی سرانه مراسم بدون غذا',
  },
  {
    key: 'food_cultural_discount_percent',
    value: 10,
    description: 'درصد تخفیف فرهنگی غذا',
  },
];

const STRICT_STRING_KEYS = new Set(['currency', 'timezone']);
const STRICT_AMOUNT_KEYS = new Set([
  'suite_cultural_discount',
  'ceremony_hourly_rate_wedding',
  'ceremony_hourly_rate_office',
  'ceremony_reception_with_food',
  'ceremony_reception_without_food',
]);

export function validateSettingKey(rawKey) {
  if (typeof rawKey !== 'string') {
    throw new AppError('کلید تنظیمات باید رشته معتبر باشد.', 400, 'VALIDATION_ERROR');
  }
  const key = rawKey.trim();
  if (FORBIDDEN_KEYS.has(key) || !SETTING_KEY_REGEX.test(key)) {
    throw new AppError(
      'فرمت کلید تنظیمات نامعتبر است (فقط حروف کوچک انگلیسی، عدد و _ مجاز است، ۲ تا ۸۰ کاراکتر).',
      400,
      'VALIDATION_ERROR'
    );
  }
  return key;
}

export function isPercentKey(key) {
  return key.endsWith('_percent');
}

export function classifySettingValue(key, rawValue) {
  if (rawValue === undefined || rawValue === null) {
    throw new AppError(`مقدار برای تنظیم "${key}" الزامی است.`, 400, 'VALIDATION_ERROR');
  }

  if (STRICT_STRING_KEYS.has(key)) {
    if (typeof rawValue !== 'string' || rawValue.trim().length === 0) {
      throw new AppError(
        `مقدار تنظیم "${key}" باید یک رشته غیرخالی باشد.`,
        400,
        'VALIDATION_ERROR'
      );
    }
    const textValue = rawValue.trim();
    if (textValue.length > MAX_TEXT_LENGTH) {
      throw new AppError(
        `طول مقدار تنظیم "${key}" بیش از حد مجاز است.`,
        400,
        'VALIDATION_ERROR'
      );
    }
    return { amountValue: null, numericValue: null, textValue };
  }

  if (isPercentKey(key)) {
    if (typeof rawValue !== 'number' || !Number.isFinite(rawValue)) {
      throw new AppError(
        `مقدار تنظیم "${key}" باید عدد معتبر بین ۰ تا ۱۰۰ باشد.`,
        400,
        'VALIDATION_ERROR'
      );
    }
    if (rawValue < 0 || rawValue > 100) {
      throw new AppError(
        `درصد "${key}" باید بین ۰ تا ۱۰۰ باشد.`,
        400,
        'VALIDATION_ERROR'
      );
    }
    return { amountValue: null, numericValue: Number(rawValue.toFixed(2)), textValue: null };
  }

  if (STRICT_AMOUNT_KEYS.has(key)) {
    if (
      typeof rawValue !== 'number' ||
      !Number.isFinite(rawValue) ||
      !Number.isInteger(rawValue) ||
      rawValue < 0 ||
      rawValue > Number.MAX_SAFE_INTEGER
    ) {
      throw new AppError(
        `مقدار تنظیم "${key}" باید عدد صحیح غیرمنفی باشد.`,
        400,
        'VALIDATION_ERROR'
      );
    }
    return { amountValue: rawValue, numericValue: null, textValue: null };
  }

  if (typeof rawValue === 'number') {
    if (!Number.isFinite(rawValue) || rawValue < 0) {
      throw new AppError(
        `مقدار عددی تنظیم "${key}" باید متناهی و غیرمنفی باشد.`,
        400,
        'VALIDATION_ERROR'
      );
    }
    if (Number.isInteger(rawValue) && rawValue <= Number.MAX_SAFE_INTEGER) {
      return { amountValue: rawValue, numericValue: null, textValue: null };
    }
    return { amountValue: null, numericValue: Number(rawValue.toFixed(2)), textValue: null };
  }

  if (typeof rawValue === 'string') {
    const textValue = rawValue.trim();
    if (textValue.length === 0 || textValue.length > MAX_TEXT_LENGTH) {
      throw new AppError(
        `مقدار متنی تنظیم "${key}" باید بین ۱ تا ${MAX_TEXT_LENGTH} کاراکتر باشد.`,
        400,
        'VALIDATION_ERROR'
      );
    }
    return { amountValue: null, numericValue: null, textValue };
  }

  throw new AppError(
    `نوع مقدار تنظیم "${key}" پشتیبانی نمی‌شود (فقط عدد یا رشته مجاز است).`,
    400,
    'VALIDATION_ERROR'
  );
}

export function rowToSetting(row) {
  let value = null;
  if (row.text_value !== null && row.text_value !== undefined) {
    value = row.text_value;
  } else if (row.amount_value !== null && row.amount_value !== undefined) {
    value = Number(row.amount_value);
  } else if (row.numeric_value !== null && row.numeric_value !== undefined) {
    value = Number(row.numeric_value);
  }

  return {
    key: row.setting_key,
    value,
    description: row.description ?? null,
    version: row.version,
    updated_at: row.updated_at,
  };
}

export function rowsToSettingsMap(rows) {
  const map = Object.create(null);
  for (const row of rows) {
    const setting = rowToSetting(row);
    map[setting.key] = setting.value;
  }
  return { ...map };
}

export function validateBulkSettingsPayload(rawSettings) {
  if (
    !rawSettings ||
    typeof rawSettings !== 'object' ||
    Array.isArray(rawSettings) ||
    Object.getPrototypeOf(rawSettings) !== Object.prototype
  ) {
    throw new AppError(
      'فیلد settings باید یک شیء معتبر شامل جفت‌های کلید و مقدار باشد.',
      400,
      'VALIDATION_ERROR'
    );
  }

  const entries = Object.entries(rawSettings);
  if (entries.length === 0) {
    throw new AppError('حداقل یک تنظیم برای به‌روزرسانی ارسال کنید.', 400, 'VALIDATION_ERROR');
  }
  if (entries.length > MAX_BULK_KEYS) {
    throw new AppError(
      `حداکثر ${MAX_BULK_KEYS} تنظیم در هر درخواست گروهی مجاز است.`,
      400,
      'VALIDATION_ERROR'
    );
  }

  const validated = [];
  const seenKeys = new Set();
  for (const [rawKey, rawValue] of entries) {
    const key = validateSettingKey(rawKey);
    if (seenKeys.has(key)) {
      throw new AppError(`کلید تکراری "${key}" در درخواست یافت شد.`, 400, 'VALIDATION_ERROR');
    }
    seenKeys.add(key);
    const classified = classifySettingValue(key, rawValue);
    validated.push({ key, rawValue, ...classified });
  }

  // مرتب‌سازی بر اساس کلید برای جلوگیری از deadlock در تراکنش‌های هم‌زمان
  validated.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return validated;
}

export async function getAllSettings(client = null) {
  const sql = `
    SELECT setting_key, amount_value, numeric_value, text_value, description, version, updated_at
    FROM settings
    ORDER BY setting_key ASC
  `;
  const result = client ? await client.query(sql) : await query(sql);
  return result.rows.map(rowToSetting);
}

export async function getSettingByKey(key, client = null) {
  const sql = `
    SELECT setting_key, amount_value, numeric_value, text_value, description, version, updated_at
    FROM settings
    WHERE setting_key = $1
  `;
  const result = client ? await client.query(sql, [key]) : await query(sql, [key]);
  if (result.rows.length === 0) return null;
  return rowToSetting(result.rows[0]);
}

export async function upsertSetting({ client, key, value, userId }) {
  const { amountValue, numericValue, textValue } = classifySettingValue(key, value);

  const beforeResult = await client.query(
    `SELECT setting_key, amount_value, numeric_value, text_value, description, version, updated_at
     FROM settings
     WHERE setting_key = $1
     FOR UPDATE`,
    [key]
  );
  const before = beforeResult.rows.length > 0 ? rowToSetting(beforeResult.rows[0]) : null;

  const upsertResult = await client.query(
    `INSERT INTO settings (setting_key, amount_value, numeric_value, text_value, updated_by, version)
     VALUES ($1, $2, $3, $4, $5, 1)
     ON CONFLICT (setting_key) DO UPDATE SET
       amount_value = EXCLUDED.amount_value,
       numeric_value = EXCLUDED.numeric_value,
       text_value = EXCLUDED.text_value,
       updated_by = EXCLUDED.updated_by,
       version = settings.version + 1
     RETURNING setting_key, amount_value, numeric_value, text_value, description, version, updated_at`,
    [key, amountValue, numericValue, textValue, userId]
  );

  const after = rowToSetting(upsertResult.rows[0]);
  return { before, after };
}

export async function ensureDefaultSettings(client = null) {
  const executor = client ? client.query.bind(client) : query;
  let insertedCount = 0;

  for (const item of DEFAULT_SETTINGS) {
    const { amountValue, numericValue, textValue } = classifySettingValue(item.key, item.value);
    const result = await executor(
      `INSERT INTO settings (setting_key, amount_value, numeric_value, text_value, description)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (setting_key) DO NOTHING
       RETURNING setting_key`,
      [item.key, amountValue, numericValue, textValue, item.description]
    );
    insertedCount += result.rowCount || 0;
  }

  return insertedCount;
}
