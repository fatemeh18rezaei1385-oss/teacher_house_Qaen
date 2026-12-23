import 'dotenv/config';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..', '..');
const backupsDir = path.resolve(projectRoot, 'backups');

/**
 * ساخت برچسب زمانی خوانا و ایمن برای نام فایل بکاپ در منطقه زمانی Asia/Tehran
 * خروجی نمونه: 2026-12-23_14-30-00
 */
function buildTimestamp() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tehran',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(new Date());

  const map = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const hour = map.hour === '24' ? '00' : map.hour;
  return `${map.year}-${map.month}-${map.day}_${hour}-${map.minute}-${map.second}`;
}

/**
 * تجزیه امن DATABASE_URL و انتقال اطلاعات اتصال از طریق متغیرهای محیطی pg_dump
 * تا رمز عبور در فهرست آرگومان‌های پردازش یا لاگ‌ها قرار نگیرد.
 */
function parseDatabaseEnv(rawDatabaseUrl) {
  let parsedUrl;
  try {
    parsedUrl = new URL(rawDatabaseUrl);
  } catch {
    throw new Error('مقدار DATABASE_URL معتبر نیست.');
  }

  if (parsedUrl.protocol !== 'postgres:' && parsedUrl.protocol !== 'postgresql:') {
    throw new Error('پروتکل DATABASE_URL باید postgres:// یا postgresql:// باشد.');
  }

  const databaseName = decodeURIComponent(parsedUrl.pathname.replace(/^\/+/, ''));
  if (!databaseName) {
    throw new Error('نام پایگاه داده در DATABASE_URL مشخص نشده است.');
  }

  const env = {
    ...process.env,
    PGHOST: parsedUrl.hostname || 'localhost',
    PGPORT: parsedUrl.port || '5432',
    PGDATABASE: databaseName,
  };

  if (parsedUrl.username) {
    env.PGUSER = decodeURIComponent(parsedUrl.username);
  }
  if (parsedUrl.password) {
    env.PGPASSWORD = decodeURIComponent(parsedUrl.password);
  }

  const sslMode = parsedUrl.searchParams.get('sslmode');
  if (sslMode) {
    env.PGSSLMODE = sslMode;
  }

  return env;
}

function formatFileSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function runPgDump(outputPath, childEnv) {
  const args = ['-Fc', '--no-owner', '--no-privileges', '-f', outputPath];

  return new Promise((resolve, reject) => {
    execFile(
      'pg_dump',
      args,
      {
        env: childEnv,
        shell: false,
        windowsHide: true,
        maxBuffer: 10 * 1024 * 1024,
      },
      (error, _stdout, stderr) => {
        if (error) {
          const safeDetail = typeof stderr === 'string' ? stderr.trim() : '';
          reject(Object.assign(error, { safeDetail }));
          return;
        }
        resolve();
      }
    );
  });
}

async function runBackup() {
  const rawDatabaseUrl = process.env.DATABASE_URL?.trim() || '';
  if (!rawDatabaseUrl) {
    console.error('[BACKUP] خطا: متغیر محیطی DATABASE_URL در فایل .env تنظیم نشده است.');
    process.exitCode = 1;
    return;
  }

  let childEnv;
  try {
    childEnv = parseDatabaseEnv(rawDatabaseUrl);
  } catch (err) {
    console.error(`[BACKUP] خطا: ${err.message}`);
    process.exitCode = 1;
    return;
  }

  fs.mkdirSync(backupsDir, { recursive: true });

  const fileName = `backup_${buildTimestamp()}.dump`;
  const outputPath = path.resolve(backupsDir, fileName);

  // اطمینان از باقی‌ماندن مسیر فایل خروجی درون پوشه backups
  if (!outputPath.startsWith(backupsDir + path.sep)) {
    console.error('[BACKUP] خطا: مسیر فایل پشتیبان نامعتبر است.');
    process.exitCode = 1;
    return;
  }

  console.log('[BACKUP] در حال تهیه نسخه پشتیبان از پایگاه داده PostgreSQL...');

  try {
    await runPgDump(outputPath, childEnv);
    const stats = fs.statSync(outputPath);
    console.log(
      `[BACKUP] نسخه پشتیبان با موفقیت ذخیره شد: backups/${fileName} (${formatFileSize(stats.size)})`
    );
  } catch (err) {
    if (fs.existsSync(outputPath)) {
      fs.unlinkSync(outputPath);
    }

    if (err.code === 'ENOENT') {
      console.error(
        '[BACKUP] خطا: دستور pg_dump یافت نشد. لطفاً PostgreSQL Client Tools را نصب کرده و به PATH اضافه کنید.'
      );
    } else {
      console.error('[BACKUP] خطا در اجرای pg_dump.');
      if (err.safeDetail) {
        console.error(`[BACKUP] جزئیات: ${err.safeDetail}`);
      }
    }
    process.exitCode = 1;
  }
}

runBackup();
