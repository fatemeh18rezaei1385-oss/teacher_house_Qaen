import { expect, test } from '@playwright/test';
import { authHeaders, loginAs, logout } from './helpers/auth';

test.describe('تنظیمات (Settings)', () => {
  let adminToken: string;

  test.beforeEach(async ({ request }) => {
    const session = await loginAs(request, 'ADMIN');
    adminToken = session.token;
  });

  test.afterEach(async ({ request }) => {
    await logout(request, adminToken);
  });

  test('دریافت کل تنظیمات و تنظیمات کلیدی، به‌روزرسانی تکی و گروهی و بازگردانی مقدار قبلی', async ({
    request,
  }) => {
    const allRes = await request.get('/api/settings', {
      headers: authHeaders(adminToken),
    });
    expect(allRes.status()).toBe(200);
    const settingsMap = await allRes.json();
    expect(settingsMap).toHaveProperty('currency');
    expect(settingsMap).toHaveProperty('timezone');

    const arrayRes = await request.get('/api/settings?format=array', {
      headers: authHeaders(adminToken),
    });
    expect(arrayRes.status()).toBe(200);
    expect(Array.isArray(await arrayRes.json())).toBeTruthy();

    const notFoundRes = await request.get('/api/settings/nonexistent_e2e_key', {
      headers: authHeaders(adminToken),
    });
    expect(notFoundRes.status()).toBe(404);

    const key = 'cultural_discount_percent';
    const originalValue = settingsMap[key] ?? 10;
    const tempValue = originalValue === 12 ? 11 : 12;

    try {
      const singleUpdateRes = await request.put(`/api/settings/${key}`, {
        headers: authHeaders(adminToken),
        data: { value: tempValue },
      });
      expect(singleUpdateRes.status()).toBe(200);
      const updated = await singleUpdateRes.json();
      expect(Number(updated.value)).toBe(tempValue);

      const getRes = await request.get(`/api/settings/${key}`, {
        headers: authHeaders(adminToken),
      });
      expect(getRes.status()).toBe(200);
      expect(Number((await getRes.json()).value)).toBe(tempValue);

      const bulkRes = await request.put('/api/settings', {
        headers: authHeaders(adminToken),
        data: {
          settings: {
            [key]: originalValue,
          },
        },
      });
      expect(bulkRes.status()).toBe(200);
      expect(Number((await bulkRes.json())[key])).toBe(Number(originalValue));
    } finally {
      await request.put(`/api/settings/${key}`, {
        headers: authHeaders(adminToken),
        data: { value: originalValue },
      });
    }
  });
});
