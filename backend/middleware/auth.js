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
 */
export function requireAuth(req, res, next) {
  const token = extractBearerToken(req);
  if (!token) {
    return res.status(401).json({
      error: 'UNAUTHORIZED',
      statusCode: 401,
      message: 'برای دسترسی به این بخش باید وارد سامانه شوید.',
    });
  }

  try {
    const decoded = verifyToken(token);
    if (!decoded || typeof decoded !== 'object' || !decoded.sub || !decoded.role) {
      return res.status(401).json({
        error: 'UNAUTHORIZED',
        statusCode: 401,
        message: 'اطلاعات توکن احراز هویت ناقص است.',
      });
    }

    req.user = {
      id: decoded.sub,
      username: decoded.username,
      role: decoded.role,
    };

    return next();
  } catch {
    return res.status(401).json({
      error: 'UNAUTHORIZED',
      statusCode: 401,
      message: 'توکن احراز هویت نامعتبر یا منقضی شده است.',
    });
  }
}
