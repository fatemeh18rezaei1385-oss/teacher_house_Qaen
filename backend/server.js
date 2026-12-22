import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import apiRouter from './routes/index.js';
import { closePool, testConnection } from './db.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const STATIC_DIR = path.join(
  ROOT_DIR,
  'farhangian2_mogtamah',
  'agentic-scheduling-blueprint',
  'standalone'
);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const isProduction = process.env.NODE_ENV === 'production';

// ۱. اعتماد به Reverse Proxy در محیط تولید (برای شناسایی صحیح IP و HTTPS)
if (isProduction) {
  app.set('trust proxy', 1);
}

// ۲. هدرهای امنیتی (سازگار با پیش‌نمایش iframe و فایل‌های HTML فعلی بدون تغییر دیزاین)
app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
    frameguard: false,
  })
);

// ۳. پیکربندی CORS بر اساس لیست مجاز (بدون wildcard روی APIهای احرازهویت‌شده)
const allowedOrigins = (process.env.CORS_ORIGIN || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin) {
        return callback(null, true);
      }

      if (allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      if (
        !isProduction &&
        /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)
      ) {
        return callback(null, true);
      }

      return callback(null, false);
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

// ۴. پارس بدنه JSON با محدودیت حجم منطقی
app.use(express.json({ limit: '1mb' }));

// ۵. فایل‌های استاتیک پروتوتایپ فعلی (بدون تغییر HTML/CSS)
app.use(express.static(STATIC_DIR, { index: 'login.html' }));

app.get(['/', '/index.html'], (_req, res) => {
  res.sendFile(path.join(STATIC_DIR, 'login.html'));
});

// ۶. محدودیت نرخ درخواست و مسیرهای پایه API
const apiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'TOO_MANY_REQUESTS',
    statusCode: 429,
    message: 'تعداد درخواست‌ها بیش از حد مجاز است؛ لطفاً کمی بعد دوباره تلاش کنید.',
  },
});

app.use('/api', apiRateLimiter, apiRouter);

// ۷. میان‌افزار ۴۰۴ برای مسیرهای ناموجود API و مدیریت خطای متمرکز
app.use('/api', notFoundHandler);
app.use(errorHandler);

let server;

async function startServer() {
  const dbStatus = await testConnection();
  if (dbStatus.connected) {
    console.log('[DB] PostgreSQL connection established.');
  } else {
    console.warn(`[DB] PostgreSQL not connected yet (${dbStatus.reason}).`);
  }

  server = app.listen(PORT, HOST, () => {
    console.log(`Server running on http://${HOST}:${PORT}`);
  });
}

async function shutdown(signal) {
  console.log(`[SERVER] Received ${signal}, shutting down...`);
  if (server) {
    server.close(async () => {
      await closePool();
      process.exit(0);
    });
  } else {
    await closePool();
    process.exit(0);
  }
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

startServer();

export default app;
