import 'dotenv/config';
import { closePool, query } from '../db.js';
import {
  BASE_CATERING_ITEMS,
  BASE_FOODS,
  BASE_SUITES,
} from '../seeds/baseSeedData.js';
import { ensureDefaultSettings } from '../services/settingsService.js';
import { hashPassword } from '../utils/bcrypt.js';

/**
 * درج idempotent داده‌های پایه (۱۳ سوئیت، ۴ غذا، ۲ نوشیدنی) در PostgreSQL.
 */
async function seedBaseCatalog() {
  let suitesInserted = 0;
  for (const s of BASE_SUITES) {
    const res = await query(
      `INSERT INTO suites (id, name, beds, bath_location, category, description, is_vip, free_rate, cultural_rate)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (id) DO NOTHING`,
      [s.id, s.name, s.beds, s.bathLocation, s.category, s.description, s.isVip, s.freeRate, s.culturalRate]
    );
    suitesInserted += res.rowCount || 0;
  }

  let foodsInserted = 0;
  for (const f of BASE_FOODS) {
    const res = await query(
      `INSERT INTO foods (slug, name, price)
       VALUES ($1, $2, $3)
       ON CONFLICT (slug) DO NOTHING`,
      [f.slug, f.name, f.price]
    );
    foodsInserted += res.rowCount || 0;
  }

  let cateringInserted = 0;
  for (const c of BASE_CATERING_ITEMS) {
    const res = await query(
      `INSERT INTO catering_items (slug, name, price)
       VALUES ($1, $2, $3)
       ON CONFLICT (slug) DO NOTHING`,
      [c.slug, c.name, c.price]
    );
    cateringInserted += res.rowCount || 0;
  }

  return { suitesInserted, foodsInserted, cateringInserted };
}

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

    const catalog = await seedBaseCatalog();
    console.log(
      `[SEED] داده‌های پایه بررسی شد (سوئیت جدید: ${catalog.suitesInserted}، غذا جدید: ${catalog.foodsInserted}، نوشیدنی جدید: ${catalog.cateringInserted}).`
    );

    const insertedSettings = await ensureDefaultSettings();
    console.log(`[SEED] تنظیمات پیش‌فرض بررسی شد (تعداد کلیدهای جدید درج‌شده: ${insertedSettings}).`);
  } catch (err) {
    console.error('[SEED] خطا در اجرای اسکریپت seed:', err.code || err.message);
    process.exitCode = 1;
  } finally {
    await closePool();
  }
}

seedAdmin();
