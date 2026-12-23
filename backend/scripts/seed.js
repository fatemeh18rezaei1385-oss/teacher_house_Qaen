import 'dotenv/config';
import { closePool, query } from '../db.js';
import { ensureDefaultSettings } from '../services/settingsService.js';
import { hashPassword } from '../utils/bcrypt.js';

async function seedAdmin() {
  const username = (process.env.INITIAL_ADMIN_USERNAME || 'admin').trim();
  const fullName = (process.env.INITIAL_ADMIN_FULL_NAME || 'مدیر سامانه').trim();
  const password = process.env.INITIAL_ADMIN_PASSWORD || '';

  if (!process.env.DATABASE_URL?.trim()) {
    console.error('[SEED] متغیر محیطی DATABASE_URL تنظیم نشده است.');
    process.exitCode = 1;
    return;
  }

  if (username.length < 3) {
    console.error('[SEED] نام کاربری مدیر باید حداقل ۳ کاراکتر باشد.');
    process.exitCode = 1;
    return;
  }

  if (password.length < 8) {
    console.error(
      '[SEED] متغیر محیطی INITIAL_ADMIN_PASSWORD باید حداقل ۸ کاراکتر باشد. مثال: INITIAL_ADMIN_PASSWORD="..." node backend/scripts/seed.js'
    );
    process.exitCode = 1;
    return;
  }

  try {
    const passwordHash = await hashPassword(password);

    const { rows } = await query(
      `INSERT INTO users (username, password_hash, full_name, role, is_active)
       VALUES ($1, $2, $3, 'ADMIN', TRUE)
       ON CONFLICT (username) DO NOTHING
       RETURNING id, username, full_name, role`,
      [username, passwordHash, fullName]
    );

    if (rows.length === 0) {
      console.log(`[SEED] کاربر "${username}" از قبل وجود دارد؛ تغییری اعمال نشد.`);
    } else {
      console.log('[SEED] کاربر مدیر اولیه با موفقیت ساخته شد:', rows[0]);
    }

    const insertedSettings = await ensureDefaultSettings();
    console.log(`[SEED] تنظیمات پیش‌فرض بررسی شد (تعداد کلیدهای جدید درج‌شده: ${insertedSettings}).`);
  } catch (err) {
    console.error('[SEED] خطا در ساخت کاربر مدیر اولیه:', err.code || err.message);
    process.exitCode = 1;
  } finally {
    await closePool();
  }
}

seedAdmin();
