import { AppError } from '../middleware/errorHandler.js';

/**
 * محاسبه دقیق و بدون تخفیف دوبل برای رزرو سوئیت (مبالغ عدد صحیح به تومان - BIGINT).
 * همخوان با constraint در PostgreSQL:
 * total_price = GREATEST(base_price - cultural_discount - manual_discount_amount, 0)
 *
 * @param {object} params
 * @param {number} params.nights تعداد شب اقامت (عدد صحیح مثبت)
 * @param {number | string} params.freeRate نرخ آزاد هر شب به تومان (suites.free_rate)
 * @param {number | string} params.culturalRate نرخ فرهنگی هر شب به تومان (suites.cultural_rate)
 * @param {boolean} params.isCultural آیا مهمان فرهنگی است؟
 * @param {number} [params.manualDiscountPercent=0] درصد تخفیف دستی (۰ تا ۱۰۰)
 */
export function calculateSuiteReservationPricing({
  nights,
  freeRate,
  culturalRate,
  isCultural,
  manualDiscountPercent = 0,
}) {
  if (!Number.isSafeInteger(nights) || nights < 1) {
    throw new AppError('تعداد شب اقامت باید حداقل ۱ شب باشد.', 400, 'VALIDATION_ERROR');
  }

  const unitFreeRate = Number(freeRate);
  const unitCulturalRate = Number(culturalRate);

  if (
    !Number.isSafeInteger(unitFreeRate) ||
    unitFreeRate <= 0 ||
    !Number.isSafeInteger(unitCulturalRate) ||
    unitCulturalRate <= 0 ||
    unitCulturalRate > unitFreeRate
  ) {
    throw new AppError('نرخ‌های سوئیت برای محاسبه معتبر نیستند.', 500, 'INTERNAL_SERVER_ERROR');
  }

  const discountPct = Number(manualDiscountPercent);
  if (!Number.isFinite(discountPct) || discountPct < 0 || discountPct > 100) {
    throw new AppError(
      'درصد تخفیف دستی باید عددی بین ۰ تا ۱۰۰ باشد.',
      400,
      'VALIDATION_ERROR'
    );
  }

  // گردکردن درصد تخفیف دستی به ۲ رقم اعشار مطابق NUMERIC(5, 2)
  const normalizedManualPct = Math.round(discountPct * 100) / 100;

  const culturalDiscountPerNight = unitFreeRate - unitCulturalRate;
  const baseAmount = nights * unitFreeRate;
  const culturalDiscountAmount = isCultural ? nights * culturalDiscountPerNight : 0;
  const afterCultural = baseAmount - culturalDiscountAmount;
  const manualDiscountAmount = Math.round(afterCultural * (normalizedManualPct / 100));
  const finalAmount = Math.max(afterCultural - manualDiscountAmount, 0);

  return {
    nights_count: nights,
    unit_free_rate_snapshot: unitFreeRate,
    unit_cultural_rate: unitCulturalRate,
    unit_cultural_discount: culturalDiscountPerNight,
    base_amount: baseAmount,
    cultural_discount_amount: culturalDiscountAmount,
    manual_discount_percent: normalizedManualPct,
    manual_discount_amount: manualDiscountAmount,
    final_amount: finalAmount,
  };
}

/**
 * محاسبه قیمت سفارش غذا یا نوشیدنی سمت سرور (مبالغ عدد صحیح به تومان - BIGINT).
 * همخوان با chk_food_orders_amounts و chk_catering_orders_amounts در PostgreSQL.
 *
 * @param {object} params
 * @param {number | string} params.unitPrice قیمت واحد قفل‌شده از جدول منو
 * @param {number} params.quantity تعداد (عدد صحیح مثبت)
 * @param {boolean} params.isCultural آیا مشتری/رزرو مشمول تخفیف فرهنگی است؟
 * @param {number} [params.culturalDiscountPercent=10] درصد تخفیف فرهنگی (پیش‌فرض ۱۰٪)
 * @param {number} [params.manualDiscountPercent=0] درصد تخفیف دستی (۰ تا ۱۰۰)
 */
export function calculateOrderLinePricing({
  unitPrice,
  quantity,
  isCultural,
  culturalDiscountPercent = 10,
  manualDiscountPercent = 0,
}) {
  const unit = Number(unitPrice);
  if (!Number.isSafeInteger(unit) || unit <= 0) {
    throw new AppError('قیمت واحد آیتم نامعتبر است.', 500, 'INTERNAL_SERVER_ERROR');
  }

  if (!Number.isSafeInteger(quantity) || quantity < 1) {
    throw new AppError('تعداد سفارش باید عدد صحیح مثبت باشد.', 400, 'VALIDATION_ERROR');
  }

  const manualPct = Number(manualDiscountPercent);
  if (!Number.isFinite(manualPct) || manualPct < 0 || manualPct > 100) {
    throw new AppError('درصد تخفیف دستی باید عددی بین ۰ تا ۱۰۰ باشد.', 400, 'VALIDATION_ERROR');
  }

  const normalizedManualPct = Math.round(manualPct * 100) / 100;
  const baseAmount = unit * quantity;
  const culturalDiscountAmount = isCultural
    ? Math.round(baseAmount * (culturalDiscountPercent / 100))
    : 0;
  const afterCultural = baseAmount - culturalDiscountAmount;
  const manualDiscountAmount = Math.round(afterCultural * (normalizedManualPct / 100));
  const finalAmount = Math.max(afterCultural - manualDiscountAmount, 0);

  return {
    unit_price: unit,
    quantity,
    base_amount: baseAmount,
    cultural_discount_amount: culturalDiscountAmount,
    manual_discount_percent: normalizedManualPct,
    manual_discount_amount: manualDiscountAmount,
    final_amount: finalAmount,
  };
}
