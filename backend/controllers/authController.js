import net from 'node:net';
import { query } from '../db.js';
import { hashPassword, verifyPassword } from '../utils/bcrypt.js';
import { signToken, verifyToken } from '../utils/jwt.js';

const INVALID_CREDENTIALS_MESSAGE = 'نام کاربری یا رمز عبور اشتباه است';

// هش ساختگی برای یکسان‌سازی زمان پاسخ در نبود نام کاربری (بدون هیچ رمز ثابت در کد)
let dummyHashPromise = null;
function getDummyHash() {
  if (!dummyHashPromise) {
    dummyHashPromise = hashPassword('__nonexistent_user_timing_guard__');
  }
  return dummyHashPromise;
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

    const { rows } = await query(
      `SELECT id, username, password_hash, full_name, role, is_active
       FROM users
       WHERE username = $1
       LIMIT 1`,
      [username]
    );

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
        if (decoded?.sub) {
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
