/**
 * خطای ساختاریافته برای پاسخ‌های استاندارد API.
 */
export class AppError extends Error {
  /**
   * @param {string} message پیام فارسی مناسب نمایش به کاربر
   * @param {number} [statusCode=500]
   * @param {string} [error='INTERNAL_SERVER_ERROR']
   */
  constructor(message, statusCode = 500, error = 'INTERNAL_SERVER_ERROR') {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.error = error;
  }
}

function mapDatabaseError(err) {
  switch (err?.code) {
    case '23505':
      return {
        statusCode: 409,
        error: 'CONFLICT',
        message: 'رکورد تکراری است و قبلاً ثبت شده است.',
      };
    case '23P01':
      return {
        statusCode: 409,
        error: 'SCHEDULE_CONFLICT',
        message: 'تداخل زمانی با رزرو فعال دیگر وجود دارد.',
      };
    case '23503':
      return {
        statusCode: 400,
        error: 'INVALID_REFERENCE',
        message: 'شناسه ارجاع‌شده نامعتبر است یا یافت نشد.',
      };
    case '23514':
    case '22P02':
      return {
        statusCode: 400,
        error: 'VALIDATION_ERROR',
        message: 'مقادیر ورودی نامعتبر یا خارج از محدوده مجاز هستند.',
      };
    case 'DB_NOT_CONFIGURED':
      return {
        statusCode: 503,
        error: 'SERVICE_UNAVAILABLE',
        message: 'اتصال به پایگاه داده هنوز پیکربندی نشده است.',
      };
    default:
      return null;
  }
}

/**
 * میان‌افزار پاسخ ۴۰۴ برای مسیرهای تعریف‌نشده زیر /api.
 */
export function notFoundHandler(req, res) {
  res.status(404).json({
    error: 'NOT_FOUND',
    statusCode: 404,
    message: `مسیر درخواستی یافت نشد: ${req.method} ${req.originalUrl}`,
  });
}

/**
 * میان‌افزار مدیریت متمرکز خطا با خروجی استاندارد { error, statusCode, message }.
 * جزئیات فنی و Stack Trace در خروجی HTTP افشا نمی‌شوند.
 */
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, _req, res, _next) {
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({
      error: 'INVALID_JSON',
      statusCode: 400,
      message: 'بدنه درخواست JSON معتبر نیست.',
    });
  }

  if (err?.name === 'JsonWebTokenError' || err?.name === 'TokenExpiredError') {
    return res.status(401).json({
      error: 'UNAUTHORIZED',
      statusCode: 401,
      message: 'توکن احراز هویت نامعتبر یا منقضی است.',
    });
  }

  const mappedDbError = mapDatabaseError(err);
  if (mappedDbError) {
    return res.status(mappedDbError.statusCode).json({
      error: mappedDbError.error,
      statusCode: mappedDbError.statusCode,
      message: mappedDbError.message,
    });
  }

  const statusCode =
    Number.isInteger(err?.statusCode) && err.statusCode >= 400 && err.statusCode < 600
      ? err.statusCode
      : 500;
  const error = typeof err?.error === 'string' ? err.error : 'INTERNAL_SERVER_ERROR';
  const message =
    statusCode < 500 && typeof err?.message === 'string'
      ? err.message
      : 'خطای داخلی سرور رخ داد.';

  if (statusCode >= 500) {
    console.error('[ERROR]', err?.code || err?.name || 'Error', err?.message || '');
  }

  return res.status(statusCode).json({
    error,
    statusCode,
    message,
  });
}
