import { AppError } from '../middleware/errorHandler.js';

export const CEREMONY_API_TO_DB_TYPE = Object.freeze({
  wedding: 'ceremony',
  condolence: 'mourning',
  office: 'meeting',
  // پذیرش مقادیر مستقیم ENUM پایگاه داده برای سازگاری کامل
  ceremony: 'ceremony',
  mourning: 'mourning',
  meeting: 'meeting',
});

export const CEREMONY_DB_TO_API_TYPE = Object.freeze({
  ceremony: 'wedding',
  mourning: 'condolence',
  meeting: 'office',
});

export const CEREMONY_LABELS = Object.freeze({
  ceremony: 'مراسم شادی',
  mourning: 'مراسم عزا',
  meeting: 'جلسه اداری',
});

export const CEREMONY_RATES = Object.freeze({
  HOURLY_EVENT: 2500000,
  HOURLY_OFFICE: 1000000,
  RECEPTION_WITH_FOOD: 50000,
  RECEPTION_WITHOUT_FOOD: 30000,
  CULTURAL_DISCOUNT_PERCENT: 10,
});

/**
 * تبدیل نوع مراسم ورودی به مقدار ENUM پایگاه داده و برچسب فارسی.
 * @param {string} rawType
 */
export function resolveCeremonyType(rawType) {
  if (typeof rawType !== 'string') {
    throw new AppError(
      'نوع مراسم نامعتبر است. مقادیر مجاز: wedding، condolence، office',
      400,
      'VALIDATION_ERROR'
    );
  }
  const key = rawType.trim().toLowerCase();
  const dbType = CEREMONY_API_TO_DB_TYPE[key];
  if (!dbType) {
    throw new AppError(
      'نوع مراسم نامعتبر است. مقادیر مجاز: wedding، condolence، office',
      400,
      'VALIDATION_ERROR'
    );
  }
  return {
    dbType,
    apiType: CEREMONY_DB_TO_API_TYPE[dbType],
    label: CEREMONY_LABELS[dbType],
  };
}

/**
 * محاسبه دقیق هزینه سالن مراسم سمت سرور (مبالغ عدد صحیح به تومان - BIGINT).
 * همخوان با chk_ceremonies_with_food_zero_hourly و chk_ceremonies_amounts در PostgreSQL.
 *
 * @param {object} params
 * @param {'ceremony' | 'mourning' | 'meeting'} params.dbType نوع مراسم در PostgreSQL
 * @param {number} params.durationHours مدت به ساعت (عدد مثبت)
 * @param {number} params.guestsCount تعداد مهمانان (عدد صحیح مثبت)
 * @param {boolean} params.hasFood آیا مراسم همراه با غذا است؟
 * @param {number | string} [params.foodUnitPrice=0] قیمت واحد غذا قفل‌شده از جدول foods
 * @param {number} [params.foodQuantity=0] تعداد پرس غذا
 * @param {boolean} [params.isCultural=true] مشمول تخفیف فرهنگی ۱۰٪
 * @param {number} [params.manualDiscountPercent=0] درصد تخفیف دستی (۰ تا ۱۰۰)
 */
export function resolveCeremonyRates(settingsMap = {}) {
  const toPositiveInt = (val, fallback) => {
    const n = Number(val);
    return Number.isSafeInteger(n) && n >= 0 ? n : fallback;
  };
  const toPercent = (val, fallback) => {
    const n = Number(val);
    return Number.isFinite(n) && n >= 0 && n <= 100 ? n : fallback;
  };

  return {
    HOURLY_EVENT: toPositiveInt(
      settingsMap.ceremony_hourly_rate_wedding,
      CEREMONY_RATES.HOURLY_EVENT
    ),
    HOURLY_OFFICE: toPositiveInt(
      settingsMap.ceremony_hourly_rate_office,
      CEREMONY_RATES.HOURLY_OFFICE
    ),
    RECEPTION_WITH_FOOD: toPositiveInt(
      settingsMap.ceremony_reception_with_food,
      CEREMONY_RATES.RECEPTION_WITH_FOOD
    ),
    RECEPTION_WITHOUT_FOOD: toPositiveInt(
      settingsMap.ceremony_reception_without_food,
      CEREMONY_RATES.RECEPTION_WITHOUT_FOOD
    ),
    CULTURAL_DISCOUNT_PERCENT: toPercent(
      settingsMap.cultural_discount_percent,
      CEREMONY_RATES.CULTURAL_DISCOUNT_PERCENT
    ),
  };
}

export function calculateCeremonyPricing({
  dbType,
  durationHours,
  guestsCount,
  hasFood,
  foodUnitPrice = 0,
  foodQuantity = 0,
  isCultural = true,
  manualDiscountPercent = 0,
  rates = CEREMONY_RATES,
}) {
  const activeRates = rates || CEREMONY_RATES;
  const duration = Number(durationHours);
  if (!Number.isFinite(duration) || duration <= 0 || duration > 24) {
    throw new AppError('مدت مراسم باید عددی بین ۰ تا ۲۴ ساعت باشد.', 400, 'VALIDATION_ERROR');
  }
  const normalizedDuration = Math.round(duration * 100) / 100;

  if (!Number.isSafeInteger(guestsCount) || guestsCount < 1) {
    throw new AppError('تعداد مهمانان باید عدد صحیح مثبت باشد.', 400, 'VALIDATION_ERROR');
  }

  const manualPct = Number(manualDiscountPercent);
  if (!Number.isFinite(manualPct) || manualPct < 0 || manualPct > 100) {
    throw new AppError('درصد تخفیف دستی باید عددی بین ۰ تا ۱۰۰ باشد.', 400, 'VALIDATION_ERROR');
  }
  const normalizedManualPct = Math.round(manualPct * 100) / 100;

  const hourlyRate = hasFood
    ? 0
    : dbType === 'meeting'
      ? activeRates.HOURLY_OFFICE
      : activeRates.HOURLY_EVENT;

  const hourlyCost = hasFood ? 0 : Math.round(hourlyRate * normalizedDuration);

  const perPersonReception = hasFood
    ? activeRates.RECEPTION_WITH_FOOD
    : activeRates.RECEPTION_WITHOUT_FOOD;

  const receptionAmount = perPersonReception * guestsCount;

  let foodAmount = 0;
  if (hasFood) {
    const unit = Number(foodUnitPrice);
    if (!Number.isSafeInteger(unit) || unit <= 0) {
      throw new AppError('قیمت غذای انتخاب‌شده نامعتبر است.', 500, 'INTERNAL_SERVER_ERROR');
    }
    if (!Number.isSafeInteger(foodQuantity) || foodQuantity < 1) {
      throw new AppError('تعداد پرس غذا باید عدد صحیح مثبت باشد.', 400, 'VALIDATION_ERROR');
    }
    foodAmount = unit * foodQuantity;
  }

  const baseAmount = hourlyCost + receptionAmount + foodAmount;
  const culturalDiscountAmount = isCultural
    ? Math.round((baseAmount * activeRates.CULTURAL_DISCOUNT_PERCENT) / 100)
    : 0;
  const afterCultural = baseAmount - culturalDiscountAmount;
  const manualDiscountAmount = Math.round((afterCultural * normalizedManualPct) / 100);
  const finalAmount = Math.max(afterCultural - manualDiscountAmount, 0);

  return {
    duration_hours: normalizedDuration,
    guests_count: guestsCount,
    has_food: Boolean(hasFood),
    is_cultural: Boolean(isCultural),
    hourly_rate: hourlyRate,
    hourly_cost: hourlyCost,
    per_person_reception: perPersonReception,
    reception_amount: receptionAmount,
    food_amount: foodAmount,
    base_amount: baseAmount,
    cultural_discount_amount: culturalDiscountAmount,
    manual_discount_percent: normalizedManualPct,
    manual_discount_amount: manualDiscountAmount,
    final_amount: finalAmount,
  };
}
