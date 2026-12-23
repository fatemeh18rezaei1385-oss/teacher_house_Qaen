import { expect, test } from '@playwright/test';
import { attachTokenToPage, authHeaders, loginAs, logout } from './helpers/auth';

test.describe('سوئیت‌ها (Suites)', () => {
  let adminToken: string;

  test.beforeEach(async ({ request }) => {
    const session = await loginAs(request, 'ADMIN');
    adminToken = session.token;
  });

  test.afterEach(async ({ request }) => {
    await logout(request, adminToken);
  });

  test('دریافت لیست سوئیت‌ها و فیلتر بر اساس وضعیت', async ({ request }) => {
    const res = await request.get('/api/suites', {
      headers: authHeaders(adminToken),
    });
    expect(res.status()).toBe(200);
    const suites = await res.json();
    expect(Array.isArray(suites)).toBeTruthy();
    expect(suites.length).toBeGreaterThanOrEqual(1);

    const first = suites[0];
    expect(first).toHaveProperty('id');
    expect(first).toHaveProperty('base_price');
    expect(first).toHaveProperty('cultural_price');
    expect(['empty', 'occupied', 'cleaning']).toContain(first.status);

    const filteredRes = await request.get('/api/suites?status=empty', {
      headers: authHeaders(adminToken),
    });
    expect(filteredRes.status()).toBe(200);
    const emptySuites = await filteredRes.json();
    expect(Array.isArray(emptySuites)).toBeTruthy();
    for (const s of emptySuites) {
      expect(s.status).toBe('empty');
    }
  });

  test('ADMIN می‌تواند قیمت سوئیت را ویرایش و سپس به مقدار اولیه بازگرداند', async ({
    request,
  }) => {
    const detailRes = await request.get('/api/suites/1', {
      headers: authHeaders(adminToken),
    });
    expect(detailRes.status()).toBe(200);
    const original = await detailRes.json();

    const updatedBasePrice = Number(original.base_price) + 10000;
    try {
      const updateRes = await request.put('/api/suites/1', {
        headers: authHeaders(adminToken),
        data: {
          base_price: updatedBasePrice,
          cultural_price: original.cultural_price,
        },
      });
      expect(updateRes.status()).toBe(200);
      const updated = await updateRes.json();
      expect(updated.base_price).toBe(updatedBasePrice);
    } finally {
      const restoreRes = await request.put('/api/suites/1', {
        headers: authHeaders(adminToken),
        data: {
          base_price: original.base_price,
          cultural_price: original.cultural_price,
          category: original.category,
        },
      });
      expect(restoreRes.status()).toBe(200);
    }
  });

  test('صفحه suites.html با توکن معتبر بدون خطای صفحه بارگذاری می‌شود', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await attachTokenToPage(page, adminToken);
    await page.goto('/suites.html');
    await expect(page).toHaveURL(/suites\.html/);
    expect(pageErrors).toEqual([]);
  });
});
