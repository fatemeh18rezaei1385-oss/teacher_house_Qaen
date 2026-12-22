/**
 * میان‌افزار کنترل دسترسی مبتنی بر نقش (RBAC) با اصل Default Deny.
 * اگر لیست نقش‌های مجاز خالی باشد یا نقش کاربر در لیست نباشد، پاسخ 403 برگردانده می‌شود.
 *
 * @param  {...string} allowedRoles مثال: requireRole('ADMIN') یا requireRole('ADMIN', 'RECEPTION')
 */
export function requireRole(...allowedRoles) {
  const allowSet = new Set(allowedRoles);

  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        error: 'UNAUTHORIZED',
        statusCode: 401,
        message: 'احراز هویت انجام نشده است.',
      });
    }

    if (allowSet.size === 0 || !allowSet.has(req.user.role)) {
      return res.status(403).json({
        error: 'FORBIDDEN',
        statusCode: 403,
        message: 'شما مجوز دسترسی به این عملیات را ندارید.',
      });
    }

    return next();
  };
}
