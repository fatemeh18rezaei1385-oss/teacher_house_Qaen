import { query } from '../db.js';
import { verifyToken } from '../utils/jwt.js';

/**
 * استخراج توکن JWT از هدر Authorization: Bearer <token>.
 * @param {import('express').Request} req
 * @returns {string | null}
 */
function extractBearerToken(req) {
  const authHeader = req.headers.authorization;
  if (typeof authHeader !== 'string') {
    return null;
  }

  const [scheme, token] = authHeader.trim().split(/\s+/);
  if (scheme !== 'Bearer' || !token) {
    return null;
  }

  return token;
}

/**
 * میان‌افزار احراز هویت: در نبود یا نامعتبر بودن JWT پاسخ 401 برمی‌گرداند.
 * در صورت اتصال پایگاه داده، فعال بودن کاربر و نقش به‌روز نیز از جدول users بررسی می‌شود.
 */
export async function requireAuth(req, res, next) {
  const token = extractBearerToken(req);
  if (!token) {
    return res.status(401).json({
      error: 'UNAUTHORIZED',
      statusCode: 401,
      message: 'برای دسترسی به این بخش باید وارد سامانه شوید.',
    });
  }

  let decoded;
  try {
    decoded = verifyToken(token);
  } catch {
    return res.status(401).json({
      error: 'UNAUTHORIZED',
      statusCode: 401,
      message: 'توکن احراز هویت نامعتبر یا منقضی شده است.',
    });
  }

  if (!decoded || typeof decoded !== 'object' || !decoded.sub || !decoded.role) {
    return res.status(401).json({
      error: 'UNAUTHORIZED',
      statusCode: 401,
      message: 'اطلاعات توکن احراز هویت ناقص است.',
    });
  }

  try {
    const { rows } = await query(
      `SELECT id, username, full_name, role, is_active
       FROM users
       WHERE id = $1
       LIMIT 1`,
      [decoded.sub]
    );

    const user = rows[0];
    if (!user || !user.is_active) {
      return res.status(401).json({
        error: 'UNAUTHORIZED',
        statusCode: 401,
        message: 'کاربر معتبر نیست یا حساب کاربری غیرفعال شده است.',
      });
    }

    req.user = {
      id: user.id,
      username: user.username,
      full_name: user.full_name,
      role: user.role,
    };

    return next();
  } catch (err) {
    return next(err);
  }
}
