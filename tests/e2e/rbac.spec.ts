import { expect, test } from '@playwright/test';
import {
  authHeaders,
  loginAs,
  logout,
  safeCleanup,
  todayGregorian,
  uniqueLabel,
} from './helpers/auth';

test.describe('کنترل دسترسی مبتنی بر نقش (RBAC)', () => {
  let receptionToken: string;
  let adminToken: string;
  let createdCostId: string | undefined;

  test.beforeEach(async ({ request }) => {
    const reception = await loginAs(request, 'RECEPTION');
    const admin = await loginAs(request, 'ADMIN');
    receptionToken = reception.token;
    adminToken = admin.token;
    createdCostId = undefined;
  });

  test.afterEach(async ({ request }) => {
    if (createdCostId) {
      await safeCleanup(
        request,
        adminToken,
        'DELETE',
        `/api/costs/${createdCostId}`
      );
    }
    await logout(request, receptionToken);
    await logout(request, adminToken);
  });

  test('RECEPTION نباید بتواند DELETE /api/costs/:id را اجرا کند (۴۰۳)، اما ADMIN مجاز است', async ({
    request,
  }) => {
    const createRes = await request.post('/api/costs', {
      headers: authHeaders(receptionToken),
      data: {
        cost_type: 'consumables',
        amount: 50000,
        cost_date: todayGregorian(),
        description: uniqueLabel('e2e-rbac-cost'),
      },
    });
    expect(createRes.status()).toBe(201);
    const cost = await createRes.json();
    createdCostId = cost.id;

    const receptionDel = await request.delete(`/api/costs/${cost.id}`, {
      headers: authHeaders(receptionToken),
    });
    expect(receptionDel.status()).toBe(403);

    const adminDel = await request.delete(`/api/costs/${cost.id}`, {
      headers: authHeaders(adminToken),
    });
    expect(adminDel.status()).toBe(200);
    createdCostId = undefined;
  });

  test('RECEPTION نباید بتواند DELETE /api/reports/daily/:date را اجرا کند (۴۰۳)', async ({
    request,
  }) => {
    const res = await request.delete(`/api/reports/daily/${todayGregorian()}`, {
      headers: authHeaders(receptionToken),
    });
    expect(res.status()).toBe(403);
  });

  test('RECEPTION نباید به GET /api/reports/monthly دسترسی داشته باشد (۴۰۳)، اما ADMIN مجاز است', async ({
    request,
  }) => {
    const today = todayGregorian();
    const recRes = await request.get(
      `/api/reports/monthly?from=${today}&to=${today}`,
      { headers: authHeaders(receptionToken) }
    );
    expect(recRes.status()).toBe(403);

    const adminRes = await request.get(
      `/api/reports/monthly?from=${today}&to=${today}`,
      { headers: authHeaders(adminToken) }
    );
    expect(adminRes.status()).toBe(200);
  });

  test('RECEPTION نباید بتواند تنظیمات را تغییر دهد (۴۰۳)', async ({ request }) => {
    const res = await request.put('/api/settings', {
      headers: authHeaders(receptionToken),
      data: {
        settings: {
          cultural_discount_percent: 10,
        },
      },
    });
    expect(res.status()).toBe(403);
  });

  test('RECEPTION نباید بتواند کالای جدید انبار تعریف کند (۴۰۳)', async ({
    request,
  }) => {
    const res = await request.post('/api/inventory', {
      headers: authHeaders(receptionToken),
      data: {
        name: uniqueLabel('e2e-rbac-item'),
        unit: 'عدد',
        current_stock: 5,
        min_stock: 2,
      },
    });
    expect(res.status()).toBe(403);
  });
});
