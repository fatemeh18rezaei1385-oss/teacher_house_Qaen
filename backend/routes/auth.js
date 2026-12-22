import express from 'express';
import rateLimit from 'express-rate-limit';
import { getMe, login, logout } from '../controllers/authController.js';
import { requireAuth } from '../middleware/auth.js';

const router = express.Router();

// محدودیت نرخ درخواست روی ورود: حداکثر ۵ تلاش در هر ۱۵ دقیقه
const loginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'TOO_MANY_REQUESTS',
    statusCode: 429,
    message: 'تعداد تلاش‌های ورود بیش از حد مجاز است؛ لطفاً ۱۵ دقیقه دیگر دوباره تلاش کنید.',
  },
});

router.post('/login', loginRateLimiter, login);
router.post('/logout', logout);
router.get('/me', requireAuth, getMe);

export default router;
