import bcrypt from 'bcrypt';

const MIN_COST = 10;
const DEFAULT_COST = 12;

function getCostFactor() {
  const parsed = Number.parseInt(process.env.BCRYPT_COST || '', 10);
  if (Number.isNaN(parsed) || parsed < MIN_COST) {
    return DEFAULT_COST;
  }
  return Math.min(parsed, 15);
}

/**
 * هش کردن رمز عبور با bcrypt و salt تصادفی یکتا.
 * @param {string} plainPassword
 * @returns {Promise<string>}
 */
export async function hashPassword(plainPassword) {
  if (typeof plainPassword !== 'string' || plainPassword.length === 0) {
    throw new TypeError('Password must be a non-empty string.');
  }
  return bcrypt.hash(plainPassword, getCostFactor());
}

/**
 * مقایسه امن رمز عبور متنی با هش ذخیره‌شده.
 * @param {string} plainPassword
 * @param {string} passwordHash
 * @returns {Promise<boolean>}
 */
export async function verifyPassword(plainPassword, passwordHash) {
  if (
    typeof plainPassword !== 'string' ||
    typeof passwordHash !== 'string' ||
    plainPassword.length === 0 ||
    passwordHash.length === 0
  ) {
    return false;
  }
  return bcrypt.compare(plainPassword, passwordHash);
}
