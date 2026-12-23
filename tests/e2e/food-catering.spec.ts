import { expect, test } from '@playwright/test';
import {
  authHeaders,
  loginAs,
  logout,
  safeCleanup,
  futureDateRange,
  uniqueLabel,
  uniquePhone,
} from './helpers/auth';

test.describe('غذا و نوشیدنی (Food & Catering)', () => {
  let adminToken: string;
  let foodId: string | undefined;
  let cateringItemId: string | undefined;
  let reservationId: string | undefined;
  let foodOrderId: string | undefined;
  let cateringOrderId: string | undefined;
  const suiteId = 11;

  test.beforeEach(async ({ request }) => {
    const session = await loginAs(request, 'ADMIN');
    adminToken = session.token;
    foodId = undefined;
    cateringItemId = undefined;
    reservationId = undefined;
    foodOrderId = undefined;
    cateringOrderId = undefined;
  });

  test.afterEach(async ({ request }) => {
    if (foodOrderId) {
      await safeCleanup(
        request,
        adminToken,
        'DELETE',
        `/api/food-orders/${foodOrderId}`
      );
    }
    if (cateringOrderId) {
      await safeCleanup(
        request,
        adminToken,
        'DELETE',
        `/api/catering-orders/${cateringOrderId}`
      );
    }
    if (reservationId) {
      await safeCleanup(
        request,
        adminToken,
        'DELETE',
        `/api/reservations/${reservationId}`
      );
      await request
        .put(`/api/suites/${suiteId}/status`, {
          headers: authHeaders(adminToken),
          data: { status: 'empty' },
        })
        .catch(() => undefined);
    }
    if (foodId) {
      await safeCleanup(request, adminToken, 'DELETE', `/api/foods/${foodId}`);
    }
    if (cateringItemId) {
      await safeCleanup(
        request,
        adminToken,
        'DELETE',
        `/api/catering-items/${cateringItemId}`
      );
    }
    await logout(request, adminToken);
  });

  test('تعریف غذا و نوشیدنی، ثبت سفارش متصل به رزرو فعال و حذف سفارش‌ها', async ({
    request,
  }) => {
    // ۱. ایجاد غذا در منو
    const foodRes = await request.post('/api/foods', {
      headers: authHeaders(adminToken),
      data: {
        name: uniqueLabel('غذای-تست'),
        price: 180000,
      },
    });
    expect(foodRes.status()).toBe(201);
    const food = await foodRes.json();
    foodId = food.id;

    // ۲. ایجاد نوشیدنی در منو
    const drinkRes = await request.post('/api/catering-items', {
      headers: authHeaders(adminToken),
      data: {
        name: uniqueLabel('نوشیدنی-تست'),
        price: 45000,
      },
    });
    expect(drinkRes.status()).toBe(201);
    const drink = await drinkRes.json();
    cateringItemId = drink.id;

    // ۳. ایجاد رزرو فعال برای اتصال سفارش‌ها
    const dates = futureDateRange(280, 1);
    const resCreate = await request.post('/api/reservations', {
      headers: authHeaders(adminToken),
      data: {
        suite_id: suiteId,
        guest_name: uniqueLabel('مهمان-غذا'),
        guest_phone: uniquePhone(),
        ...dates,
        is_cultural: true,
      },
    });
    expect(resCreate.status()).toBe(201);
    const reservation = await resCreate.json();
    reservationId = reservation.id;

    // ۴. ثبت سفارش غذا با تخفیف فرهنگی خودکار
    const foodOrderRes = await request.post('/api/food-orders', {
      headers: authHeaders(adminToken),
      data: {
        reservation_id: reservation.id,
        food_id: food.id,
        quantity: 2,
      },
    });
    expect(foodOrderRes.status()).toBe(201);
    const foodOrder = await foodOrderRes.json();
    foodOrderId = foodOrder.id;
    expect(foodOrder.base_amount).toBe(360000);
    expect(foodOrder.cultural_discount_amount).toBeGreaterThan(0);

    // ۵. ثبت سفارش نوشیدنی
    const cateringOrderRes = await request.post('/api/catering-orders', {
      headers: authHeaders(adminToken),
      data: {
        reservation_id: reservation.id,
        item_id: drink.id,
        quantity: 3,
      },
    });
    expect(cateringOrderRes.status()).toBe(201);
    const cateringOrder = await cateringOrderRes.json();
    cateringOrderId = cateringOrder.id;
    expect(cateringOrder.base_amount).toBe(135000);

    // ۶. بررسی لیست سفارش‌های رزرو
    const listFoodOrders = await request.get(
      `/api/food-orders?reservation_id=${reservation.id}`,
      { headers: authHeaders(adminToken) }
    );
    expect(listFoodOrders.status()).toBe(200);
    expect((await listFoodOrders.json()).length).toBeGreaterThanOrEqual(1);

    const listCateringOrders = await request.get(
      `/api/catering-orders?reservation_id=${reservation.id}`,
      { headers: authHeaders(adminToken) }
    );
    expect(listCateringOrders.status()).toBe(200);
    expect((await listCateringOrders.json()).length).toBeGreaterThanOrEqual(1);

    // ۷. حذف سفارش‌های تسویه‌نشده
    const delFoodOrder = await request.delete(`/api/food-orders/${foodOrder.id}`, {
      headers: authHeaders(adminToken),
    });
    expect(delFoodOrder.status()).toBe(200);
    foodOrderId = undefined;

    const delCateringOrder = await request.delete(
      `/api/catering-orders/${cateringOrder.id}`,
      { headers: authHeaders(adminToken) }
    );
    expect(delCateringOrder.status()).toBe(200);
    cateringOrderId = undefined;
  });
});
