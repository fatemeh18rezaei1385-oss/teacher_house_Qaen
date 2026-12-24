/**
 * داده‌های پایه مشترک (Seed Data) برای هر دو حالت:
 * - حالت Demo درون‌حافظه (backend/demo/demoStore.js)
 * - اسکریپت Seed پایگاه داده PostgreSQL (backend/scripts/seed.js)
 *
 * شامل ۱۳ سوئیت، ۴ غذا و ۲ نوشیدنی مطابق SRS.
 * هیچ داده تستی/تراکنشی (رزرو، سفارش، مراسم، هزینه، انبار، فاکتور) در این فایل قرار ندارد.
 */

export function buildSuiteType(beds, bathLocation, isVip) {
  const bathLabel = bathLocation === 'outside' ? 'بیرون' : 'داخل';
  return `${beds} خوابه ${bathLabel}${isVip ? ' (VIP)' : ''}`;
}

export const BASE_SUITES = [
  { id: 1, name: 'سوئیت ۱', beds: 3, bathLocation: 'inside', category: 'medium', description: 'سوئیت ۳ خوابه داخل (متوسط)', isVip: false, freeRate: 1300000, culturalRate: 1100000 },
  { id: 2, name: 'سوئیت ۲', beds: 2, bathLocation: 'inside', category: 'medium', description: 'سوئیت ۲ خوابه داخل (متوسط)', isVip: false, freeRate: 900000, culturalRate: 700000 },
  { id: 3, name: 'سوئیت ۳', beds: 2, bathLocation: 'inside', category: 'medium', description: 'سوئیت ۲ خوابه داخل (متوسط)', isVip: false, freeRate: 900000, culturalRate: 700000 },
  { id: 4, name: 'سوئیت ۴', beds: 2, bathLocation: 'outside', category: 'economic', description: 'سوئیت ۲ خوابه بیرون (اقتصادی)', isVip: false, freeRate: 800000, culturalRate: 600000 },
  { id: 5, name: 'سوئیت ۵', beds: 2, bathLocation: 'outside', category: 'economic', description: 'سوئیت ۲ خوابه بیرون (اقتصادی)', isVip: false, freeRate: 800000, culturalRate: 600000 },
  { id: 6, name: 'سوئیت ۶', beds: 3, bathLocation: 'inside', category: 'medium', description: 'سوئیت ۳ خوابه داخل (متوسط)', isVip: false, freeRate: 1300000, culturalRate: 1100000 },
  { id: 7, name: 'سوئیت ۷', beds: 3, bathLocation: 'inside', category: 'medium', description: 'سوئیت ۳ خوابه داخل (متوسط)', isVip: false, freeRate: 1300000, culturalRate: 1100000 },
  { id: 8, name: 'سوئیت ۸', beds: 2, bathLocation: 'inside', category: 'medium', description: 'سوئیت ۲ خوابه داخل (متوسط)', isVip: false, freeRate: 900000, culturalRate: 700000 },
  { id: 9, name: 'سوئیت ۹', beds: 2, bathLocation: 'inside', category: 'medium', description: 'سوئیت ۲ خوابه داخل (متوسط)', isVip: false, freeRate: 900000, culturalRate: 700000 },
  { id: 10, name: 'سوئیت ۱۰', beds: 2, bathLocation: 'inside', category: 'medium', description: 'سوئیت ۲ خوابه داخل (متوسط)', isVip: false, freeRate: 900000, culturalRate: 700000 },
  { id: 11, name: 'سوئیت ۱۱', beds: 2, bathLocation: 'inside', category: 'medium', description: 'سوئیت ۲ خوابه داخل (متوسط)', isVip: false, freeRate: 900000, culturalRate: 700000 },
  { id: 12, name: 'سوئیت ۱۲', beds: 4, bathLocation: 'inside', category: 'vip', description: 'سوئیت ۴ خوابه داخل (VIP)', isVip: true, freeRate: 1500000, culturalRate: 1300000 },
  { id: 13, name: 'سوئیت ۱۳', beds: 4, bathLocation: 'inside', category: 'vip', description: 'سوئیت ۴ خوابه داخل (VIP)', isVip: true, freeRate: 1500000, culturalRate: 1300000 },
];

export const BASE_FOODS = [
  { slug: 'chelo-kabab', name: 'چلوکباب', price: 600000 },
  { slug: 'chelo-morgh', name: 'چلو مرغ', price: 400000 },
  { slug: 'joojeh-kabab', name: 'جوجه‌کباب', price: 500000 },
  { slug: 'vaziri', name: 'وزیری', price: 700000 },
];

export const BASE_CATERING_ITEMS = [
  { slug: 'drink-soda', name: 'نوشابه', price: 55000 },
  { slug: 'drink-water', name: 'آب معدنی', price: 40000 },
];
