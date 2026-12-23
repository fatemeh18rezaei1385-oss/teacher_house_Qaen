import { expect, test } from '@playwright/test';
import {
  authHeaders,
  loginAs,
  logout,
  safeCleanup,
  todayGregorian,
  uniqueLabel,
} from './helpers/auth';

test.describe('هزینه‌ها (Costs)', () => {
  let adminToken: string;
  let createdCostId: string | undefined;

  test.beforeEach(async ({ request }) => {
    const session = await loginAs(request, 'ADMIN');
    adminToken = session.token;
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
    await logout(request, adminToken);
  });

  test('ثبت، فیلتر، ویرایش و حذف هزینه همراه با بررسی جمع کل', async ({
    request,
  }) => {
    const today = todayGregorian();
    const desc = uniqueLabel('e2e-cost');

    const createRes = await request.post('/api/costs', {
      headers: authHeaders(adminToken),
      data: {
        cost_type: 'repairs',
        amount: 120000,
        cost_date: today,
        description: desc,
      },
    });
    expect(createRes.status()).toBe(201);
    const created = await createRes.json();
    createdCostId = created.id;
    expect(created.amount).toBe(120000);
    expect(created.cost_type).toBe('repairs');

    const listRes = await request.get(
      `/api/costs?from=${today}&to=${today}&type=repairs`,
      { headers: authHeaders(adminToken) }
    );
    expect(listRes.status()).toBe(200);
    const listBody = await listRes.json();
    expect(Array.isArray(listBody.items)).toBeTruthy();
    expect(listBody.total_amount).toBeGreaterThanOrEqual(120000);
    expect(listBody.items.some((item: { id: string }) => item.id === created.id)).toBeTruthy();

    const updateRes = await request.put(`/api/costs/${created.id}`, {
      headers: authHeaders(adminToken),
      data: {
        amount: 150000,
        description: `${desc}-updated`,
      },
    });
    expect(updateRes.status()).toBe(200);
    const updated = await updateRes.json();
    expect(updated.amount).toBe(150000);

    const deleteRes = await request.delete(`/api/costs/${created.id}`, {
      headers: authHeaders(adminToken),
    });
    expect(deleteRes.status()).toBe(200);
    createdCostId = undefined;
  });
});
