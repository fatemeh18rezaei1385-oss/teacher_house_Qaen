import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';

const FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');
const ALGORITHM = 'HS256';
let warnedMissingSecret = false;

function getJwtSecret() {
  const configured = process.env.JWT_SECRET?.trim();
  if (configured) {
    return configured;
  }

  if (!warnedMissingSecret) {
    warnedMissingSecret = true;
    if (process.env.NODE_ENV === 'production') {
      console.warn(
        '[JWT] JWT_SECRET is not set in production; using an ephemeral in-memory key.'
      );
    }
  }
  return FALLBACK_SECRET;
}

/**
 * امضای توکن JWT با الگوریتم صریح HS256.
 * @param {object} payload
 * @param {import('jsonwebtoken').SignOptions} [options]
 */
export function signToken(payload, options = {}) {
  const expiresIn = process.env.JWT_EXPIRES_IN?.trim() || '8h';
  return jwt.sign(payload, getJwtSecret(), {
    algorithm: ALGORITHM,
    expiresIn,
    ...options,
  });
}

/**
 * اعتبارسنجی توکن JWT و جلوگیری از پذیرش الگوریتم‌های نامعتبر (مثل none).
 * @param {string} token
 */
export function verifyToken(token) {
  return jwt.verify(token, getJwtSecret(), {
    algorithms: [ALGORITHM],
  });
}
