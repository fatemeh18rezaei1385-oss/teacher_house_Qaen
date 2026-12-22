const PERSIAN_DIGIT_BASE = '۰'.charCodeAt(0);
const ARABIC_DIGIT_BASE = '٠'.charCodeAt(0);

/**
 * تبدیل ارقام فارسی (۰-۹) و عربی (٠-٩) به ارقام انگلیسی (0-9).
 * @param {string | number | null | undefined} value
 * @returns {string}
 */
export function normalizeDigits(value) {
  if (value === null || value === undefined) {
    return '';
  }

  return String(value)
    .replace(/[۰-۹]/g, (ch) => String(ch.charCodeAt(0) - PERSIAN_DIGIT_BASE))
    .replace(/[٠-٩]/g, (ch) => String(ch.charCodeAt(0) - ARABIC_DIGIT_BASE));
}

/**
 * یکسان‌سازی شماره موبایل/تلفن (تبدیل ارقام و حذف فاصله و خط تیره).
 * @param {string | number | null | undefined} phone
 * @returns {string}
 */
export function normalizePhone(phone) {
  return normalizeDigits(phone).replace(/[\s\-()]/g, '').trim();
}
