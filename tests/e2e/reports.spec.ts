import { expect, test } from '@playwright/test';
import {
  attachTokenToPage,
  authHeaders,
  loginAs,
  logout,
  todayGregorian,
} from './helpers/auth';

test.describe('گزارش‌ها (Reports)', () => {
  let adminToken: string;

  test.beforeEach(async ({ request }) => {
    const session = await loginAs(request, 'ADMIN');
    adminToken = session.token;
  });

  test.afterEach(async ({ request }) => {
    await logout(request, adminToken);
  });

  test('گزارش روزانه برای ADMIN شامل درآمد، هزینه، سود خالص و لیست‌هاست', async ({
    request,
  }) => {
    const today = todayGregorian();
    const res = await request.get(`/api/reports/daily?date=${today}`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status()).toBe(200);
    const report = await res.json();
    expect(report).toHaveProperty('date');
    expect(report).toHaveProperty('revenue');
    expect(report).toHaveProperty('costs');
    expect(report).toHaveProperty('net_profit');
    expect(report).toHaveProperty('settled_count');
    expect(report).toHaveProperty('active_reservations');
    expect(Array.isArray(report.settled_invoices)).toBeTruthy();
    expect(Array.isArray(report.active_reservations_list)).toBeTruthy();
  });

  test('گزارش ماهانه برای ADMIN شامل جمع‌ها و تفکیک روزانه است', async ({
    request,
  }) => {
    const today = todayGregorian();
    const res = await request.get(
      `/api/reports/monthly?from=${today}&to=${today}`,
      { headers: authHeaders(adminToken) }
    );
    expect(res.status()).toBe(200);
    const report = await res.json();
    expect(report).toHaveProperty('from');
    expect(report).toHaveProperty('to');
    expect(report).toHaveProperty('total_revenue');
    expect(report).toHaveProperty('total_costs');
    expect(report).toHaveProperty('net_profit');
    expect(report).toHaveProperty('settled_count');
    expect(Array.isArray(report.daily_breakdown)).toBeTruthy();
  });

  test('صفحه reports.html با توکن معتبر بدون خطای صفحه بارگذاری می‌شود', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await attachTokenToPage(page, adminToken);
    await page.goto('/reports.html');
    await expect(page).toHaveURL(/reports\.html/);
    expect(pageErrors).toEqual([]);
  });
});
