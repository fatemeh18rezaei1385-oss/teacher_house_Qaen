import { expect, test } from '@playwright/test';
import {
  authHeaders,
  futureIsoDateTime,
  loginAs,
  logout,
  safeCleanup,
  uniqueLabel,
  uniquePhone,
} from './helpers/auth';

test.describe('مراسم و سالن (Ceremonies)', () => {
  let adminToken: string;
  let createdCeremonyIds: string[] = [];
  let createdFoodId: string | undefined;

  test.beforeEach(async ({ request }) => {
    const session = await loginAs(request, 'ADMIN');
    adminToken = session.token;
    createdCeremonyIds = [];
    createdFoodId = undefined;
  });

  test.afterEach(async ({ request }) => {
    for (const id of createdCeremonyIds) {
      await safeCleanup(
        request,
        adminToken,
        'DELETE',
        `/api/ceremonies/${id}`
      );
    }
    if (createdFoodId) {
      await safeCleanup(
        request,
        adminToken,
        'DELETE',
        `/api/foods/${createdFoodId}`
      );
    }
    await logout(request, adminToken);
  });

  test('ثبت مراسم با غذا و محاسبه خودکار قیمت (hourly_rate = 0)', async ({
    request,
  }) => {
    const foodRes = await request.post('/api/foods', {
      headers: authHeaders(adminToken),
      data: {
        name: uniqueLabel('غذای-مراسم'),
        price: 200000,
      },
    });
    expect(foodRes.status()).toBe(201);
    const food = await foodRes.json();
    createdFoodId = food.id;

    const startDatetime = futureIsoDateTime(210, 12);
    const ceremonyRes = await request.post('/api/ceremonies', {
      headers: authHeaders(adminToken),
      data: {
        ceremony_type: 'wedding',
        customer_name: uniqueLabel('میزبان-باغذا'),
        customer_phone: uniquePhone(),
        start_datetime: startDatetime,
        duration_hours: 4,
        guests_count: 50,
        has_food: true,
        food_id: food.id,
        food_quantity: 50,
        manual_discount_percent: 0,
      },
    });
    expect(ceremonyRes.status()).toBe(201);
    const ceremony = await ceremonyRes.json();
    createdCeremonyIds.push(ceremony.id);
    expect(ceremony.has_food).toBe(true);
    expect(ceremony.hourly_rate).toBe(0);
    expect(ceremony.food_amount).toBe(10_000_000);
    expect(ceremony.final_amount).toBeGreaterThan(0);
  });

  test('ثبت مراسم بدون غذا و جلوگیری از تداخل زمانی سالن (۴۰۹)', async ({
    request,
  }) => {
    const startDatetime = futureIsoDateTime(215, 14);
    const firstRes = await request.post('/api/ceremonies', {
      headers: authHeaders(adminToken),
      data: {
        ceremony_type: 'office',
        customer_name: uniqueLabel('جلسه-اداری'),
        customer_phone: uniquePhone(),
        start_datetime: startDatetime,
        duration_hours: 3,
        guests_count: 25,
        has_food: false,
        manual_discount_percent: 0,
      },
    });
    expect(firstRes.status()).toBe(201);
    const ceremony = await firstRes.json();
    createdCeremonyIds.push(ceremony.id);
    expect(ceremony.has_food).toBe(false);
    expect(ceremony.hourly_rate).toBeGreaterThan(0);
    expect(ceremony.food_amount).toBe(0);

    // مراسم متداخل در همان بازه زمانی باید ۴۰۹ برگرداند
    const overlapRes = await request.post('/api/ceremonies', {
      headers: authHeaders(adminToken),
      data: {
        ceremony_type: 'condolence',
        customer_name: uniqueLabel('مراسم-متداخل'),
        customer_phone: uniquePhone(),
        start_datetime: futureIsoDateTime(215, 15),
        duration_hours: 2,
        guests_count: 40,
        has_food: false,
      },
    });
    expect(overlapRes.status()).toBe(409);
  });

  test('دریافت یادآوری مراسم‌های امروز و فردا', async ({ request }) => {
    const res = await request.get('/api/ceremonies/reminders', {
      headers: authHeaders(adminToken),
    });
    expect(res.status()).toBe(200);
    const reminders = await res.json();
    expect(Array.isArray(reminders.today)).toBeTruthy();
    expect(Array.isArray(reminders.tomorrow)).toBeTruthy();
  });
});
