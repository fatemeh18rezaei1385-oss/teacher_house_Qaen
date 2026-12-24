import net from 'node:net';
import { query } from '../db.js';
import { hashPassword, verifyPassword } from '../utils/bcrypt.js';
import { signToken, verifyToken } from '../utils/jwt.js';

const INVALID_CREDENTIALS_MESSAGE = 'نام کاربری یا رمز عبور اشتباه است';
const DB_UNAVAILABLE_CODES = new Set([
  'DB_NOT_CONFIGURED',
  'ECONNREFUSED',
  'ENOTFOUND',
  'ETIMEDOUT',
  'ECONNRESET',
  '57P03',
]);

export const DEV_FALLBACK_USER_ID = '00000000-0000-0000-0000-000000000000';

// هش ساختگی برای یکسان‌سازی زمان پاسخ در نبود نام کاربری (بدون هیچ رمز ثابت در کد)
let dummyHashPromise = null;
function getDummyHash() {
  if (!dummyHashPromise) {
    dummyHashPromise = hashPassword('__nonexistent_user_timing_guard__');
  }
  return dummyHashPromise;
}

// کش هش رمز عبور آزمایشی خوانده‌شده از متغیر محیطی (بدون ذخیره رمز در کد)
let cachedFallbackConfig = null;
let warnedDevFallback = false;

export function isDatabaseUnavailableError(err) {
  return Boolean(err?.code && DB_UNAVAILABLE_CODES.has(err.code));
}

export function getDevFallbackConfig() {
  if (process.env.NODE_ENV === 'production') {
    return null;
  }

  const password = process.env.DEV_FALLBACK_ADMIN_PASSWORD || '';
  if (!password) {
    return null;
  }

  const username = (
    process.env.DEV_FALLBACK_ADMIN_USERNAME ||
    process.env.INITIAL_ADMIN_USERNAME ||
    'admin'
  ).trim();
  if (!username) {
    return null;
  }

  const fullName = (
    process.env.INITIAL_ADMIN_FULL_NAME || 'کاربر آزمایشی موقت'
  ).trim();

  if (
    !cachedFallbackConfig ||
    cachedFallbackConfig.username !== username ||
    cachedFallbackConfig.password !== password
  ) {
    cachedFallbackConfig = {
      id: DEV_FALLBACK_USER_ID,
      username,
      full_name: fullName,
      role: 'ADMIN',
      password,
      hashPromise: hashPassword(password),
    };
  }

  return cachedFallbackConfig;
}

async function handleDevFallbackLogin(req, res, username, rawPassword) {
  const fallback = getDevFallbackConfig();
  if (!fallback) {
    return res.status(503).json({
      error: 'SERVICE_UNAVAILABLE',
      statusCode: 503,
      message:
        'اتصال به پایگاه داده هنوز پیکربندی نشده است. برای تست موقت، متغیر DEV_FALLBACK_ADMIN_PASSWORD را در فایل .env تنظیم کنید.',
    });
  }

  if (!warnedDevFallback) {
    warnedDevFallback = true;
    console.warn(
      '[AUTH][DEV-FALLBACK] PostgreSQL is unavailable; using temporary in-memory login from env vars.'
    );
  }

  const hashToCompare =
    username === fallback.username
      ? await fallback.hashPromise
      : await getDummyHash();
  const passwordMatches = await verifyPassword(rawPassword, hashToCompare);

  if (username !== fallback.username || !passwordMatches) {
    return res.status(401).json({
      error: 'UNAUTHORIZED',
      statusCode: 401,
      message: INVALID_CREDENTIALS_MESSAGE,
    });
  }

  const token = signToken({
    sub: fallback.id,
    username: fallback.username,
    full_name: fallback.full_name,
    role: fallback.role,
    dev_fallback: true,
  });

  return res.status(200).json({
    token,
    mode: 'dev_fallback',
    user: {
      id: fallback.id,
      username: fallback.username,
      full_name: fallback.full_name,
      role: fallback.role,
    },
  });
}

function getSafeIp(req) {
  const candidate = typeof req.ip === 'string' ? req.ip.trim() : '';
  if (!candidate) return null;
  const normalized = candidate.startsWith('::ffff:')
    ? candidate.slice(7)
    : candidate;
  return net.isIP(normalized) ? normalized : null;
}

async function writeAuditLog({ req, actorUserId = null, action, entityId = null, afterJson = null }) {
  try {
    await query(
      `INSERT INTO audit_logs
         (actor_user_id, action, entity_type, entity_id, after_json, ip_address, user_agent)
       VALUES ($1, $2, 'users', $3, $4::jsonb, $5::inet, $6)`,
      [
        actorUserId,
        action,
        entityId,
        afterJson ? JSON.stringify(afterJson) : null,
        getSafeIp(req),
        typeof req.headers['user-agent'] === 'string'
          ? req.headers['user-agent'].slice(0, 500)
          : null,
      ]
    );
  } catch (err) {
    console.error('[AUDIT] Failed to record auth audit event:', err.code || err.message);
  }
}

/**
 * POST /api/auth/login
 * بررسی نام کاربری و رمز عبور با bcrypt، ثبت تلاش ناموفق در audit_logs و صدور JWT.
 */
export async function login(req, res, next) {
  try {
    const rawUsername = req.body?.username;
    const rawPassword = req.body?.password;

    if (
      typeof rawUsername !== 'string' ||
      typeof rawPassword !== 'string' ||
      rawUsername.trim().length === 0 ||
      rawPassword.length === 0
    ) {
      return res.status(401).json({
        error: 'UNAUTHORIZED',
        statusCode: 401,
        message: INVALID_CREDENTIALS_MESSAGE,
      });
    }

    const username = rawUsername.trim();

    let rows;
    try {
      const result = await query(
        `SELECT id, username, password_hash, full_name, role, is_active
         FROM users
         WHERE username = $1
         LIMIT 1`,
        [username]
      );
      rows = result.rows;
    } catch (dbErr) {
      if (isDatabaseUnavailableError(dbErr)) {
        return handleDevFallbackLogin(req, res, username, rawPassword);
      }
      throw dbErr;
    }

    const user = rows[0];
    const hashToCompare = user?.password_hash || (await getDummyHash());
    const passwordMatches = await verifyPassword(rawPassword, hashToCompare);

    if (!user || !passwordMatches) {
      await writeAuditLog({
        req,
        actorUserId: user?.id || null,
        action: 'LOGIN_FAILED',
        entityId: user?.id || null,
        afterJson: { username, reason: user ? 'wrong_password' : 'user_not_found' },
      });

      return res.status(401).json({
        error: 'UNAUTHORIZED',
        statusCode: 401,
        message: INVALID_CREDENTIALS_MESSAGE,
      });
    }

    if (!user.is_active) {
      await writeAuditLog({
        req,
        actorUserId: user.id,
        action: 'LOGIN_FAILED',
        entityId: user.id,
        afterJson: { username: user.username, reason: 'inactive_user' },
      });

      return res.status(401).json({
        error: 'UNAUTHORIZED',
        statusCode: 401,
        message: INVALID_CREDENTIALS_MESSAGE,
      });
    }

    await query(
      `UPDATE users SET last_login_at = NOW() WHERE id = $1`,
      [user.id]
    );

    const token = signToken({
      sub: user.id,
      username: user.username,
      full_name: user.full_name,
      role: user.role,
    });

    await writeAuditLog({
      req,
      actorUserId: user.id,
      action: 'LOGIN_SUCCESS',
      entityId: user.id,
      afterJson: { username: user.username, role: user.role },
    });

    return res.status(200).json({
      token,
      user: {
        id: user.id,
        username: user.username,
        full_name: user.full_name,
        role: user.role,
      },
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/auth/logout
 * خروج منطقی کاربر (با توجه به JWT بدون وضعیت، توکن در سمت کلاینت پاک می‌شود).
 */
export async function logout(req, res) {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) {
      try {
        const decoded = verifyToken(token);
        if (decoded?.sub && !decoded.dev_fallback) {
          await writeAuditLog({
            req,
            actorUserId: decoded.sub,
            action: 'LOGOUT',
            entityId: decoded.sub,
          });
        }
      } catch {
        // در زمان خروج، توکن منقضی یا نامعتبر نباید مانع پاسخ ۲۰۰ شود.
      }
    }
  }

  return res.status(200).json({
    message: 'خروج موفق',
  });
}

/**
 * GET /api/auth/me
 * دریافت اطلاعات کاربر جاری احرازهویت‌شده (بدون password_hash).
 */
export async function getMe(req, res, next) {
  try {
    if (req.user?.dev_fallback) {
      return res.status(200).json({
        id: req.user.id,
        username: req.user.username,
        full_name: req.user.full_name,
        role: req.user.role,
        mode: 'dev_fallback',
      });
    }

    const { rows } = await query(
      `SELECT id, username, full_name, role
       FROM users
       WHERE id = $1 AND is_active = TRUE
       LIMIT 1`,
      [req.user.id]
    );

    const user = rows[0];
    if (!user) {
      return res.status(401).json({
        error: 'UNAUTHORIZED',
        statusCode: 401,
        message: 'کاربر معتبر نیست یا حساب کاربری غیرفعال شده است.',
      });
    }

    return res.status(200).json({
      id: user.id,
      username: user.username,
      full_name: user.full_name,
      role: user.role,
    });
  } catch (err) {
    return next(err);
  }
}
