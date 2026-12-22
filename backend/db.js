import pg from 'pg';

const { Pool } = pg;

let pool = null;

/**
 * ایجاد یا بازگرداندن Connection Pool پایگاه داده PostgreSQL.
 * در صورت تنظیم نبودن DATABASE_URL، خطای کنترل‌شده برگردانده می‌شود تا سرور متوقف نشود.
 */
export function getPool() {
  if (pool) {
    return pool;
  }

  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    return null;
  }

  const isProduction = process.env.NODE_ENV === 'production';

  pool = new Pool({
    connectionString,
    max: Number(process.env.DB_POOL_MAX) || 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
    ssl:
      process.env.DB_SSL === 'true'
        ? { rejectUnauthorized: isProduction }
        : false,
  });

  pool.on('error', (err) => {
    console.error('[DB] Unexpected idle client error:', err.code || err.message);
  });

  return pool;
}

/**
 * اجرای کوئری پارامتری امن روی Pool.
 * @param {string} text متن SQL با placeholderهای $1, $2, ...
 * @param {Array<unknown>} [params] پارامترهای کوئری
 */
export async function query(text, params = []) {
  const activePool = getPool();
  if (!activePool) {
    const err = new Error('اتصال به پایگاه داده پیکربندی نشده است.');
    err.statusCode = 503;
    err.code = 'DB_NOT_CONFIGURED';
    throw err;
  }
  return activePool.query(text, params);
}

/**
 * اجرای مجموعه‌ای از عملیات در یک تراکنش اتمیک PostgreSQL (BEGIN / COMMIT / ROLLBACK).
 * @template T
 * @param {(client: import('pg').PoolClient) => Promise<T>} callback
 * @returns {Promise<T>}
 */
export async function withTransaction(callback) {
  const activePool = getPool();
  if (!activePool) {
    const err = new Error('اتصال به پایگاه داده پیکربندی نشده است.');
    err.statusCode = 503;
    err.code = 'DB_NOT_CONFIGURED';
    throw err;
  }

  const client = await activePool.connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * بررسی سلامت اتصال به PostgreSQL در زمان راه‌اندازی یا health check.
 */
export async function testConnection() {
  const activePool = getPool();
  if (!activePool) {
    return { connected: false, reason: 'DATABASE_URL not configured' };
  }

  try {
    await activePool.query('SELECT 1');
    return { connected: true };
  } catch (err) {
    return { connected: false, reason: err.code || 'CONNECTION_FAILED' };
  }
}

/**
 * بستن تمیز Connection Pool هنگام خاموش شدن سرور.
 */
export async function closePool() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
