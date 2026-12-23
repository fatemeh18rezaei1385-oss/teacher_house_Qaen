import { expect, test } from '@playwright/test';
import {
  authHeaders,
  getRoleCredentials,
  loginAs,
  loginFresh,
  logout,
} from './helpers/auth';

test.describe('احراز هویت (Authentication)', () => {
  let activeToken: string | undefined;

  test.beforeEach(async () => {
    activeToken = undefined;
  });

  test.afterEach(async ({ request }) => {
    await logout(request, activeToken);
  });

  test('دسترسی به /api/auth/me بدون توکن باید ۴۰۱ برگرداند', async ({ request }) => {
    const res = await request.get('/api/auth/me');
    expect(res.status()).toBe(401);
  });

  test('دسترسی به /api/auth/me با توکن نامعتبر باید ۴۰۱ برگرداند', async ({ request }) => {
    const res = await request.get('/api/auth/me', {
      headers: authHeaders('invalid.jwt.token'),
    });
    expect(res.status()).toBe(401);
  });

  test('صفحه login.html بدون خطای کنسول بارگذاری می‌شود', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/login.html');
    await expect(page).toHaveURL(/login\.html/);
    await expect(page.locator('input[type="password"]')).toBeVisible();
    expect(pageErrors).toEqual([]);
  });

  test('ورود موفق با نقش ADMIN و بررسی /api/auth/me', async ({ request }) => {
    const session = await loginFresh(request, 'ADMIN');
    activeToken = session.token;

    const meRes = await request.get('/api/auth/me', {
      headers: authHeaders(session.token),
    });
    expect(meRes.status()).toBe(200);
    const me = await meRes.json();
    expect(me.role).toBe('ADMIN');
    expect(me.username).toBe(session.user.username);
    expect(me).not.toHaveProperty('password_hash');
  });

  test('ورود موفق با نقش RECEPTION و بررسی /api/auth/me', async ({ request }) => {
    const session = await loginFresh(request, 'RECEPTION');
    activeToken = session.token;

    const meRes = await request.get('/api/auth/me', {
      headers: authHeaders(session.token),
    });
    expect(meRes.status()).toBe(200);
    const me = await meRes.json();
    expect(me.role).toBe('RECEPTION');
    expect(me.username).toBe(session.user.username);
    expect(me).not.toHaveProperty('password_hash');
  });

  test('ورود با رمز عبور اشتباه باید ۴۰۱ برگرداند', async ({ request }) => {
    const adminCreds = getRoleCredentials('ADMIN');
    test.skip(
      !adminCreds,
      'متغیر محیطی E2E_ADMIN_PASSWORD تنظیم نشده است.'
    );

    const res = await request.post('/api/auth/login', {
      data: {
        username: adminCreds!.username,
        password: `${adminCreds!.password}_wrong_pw`,
      },
    });
    expect(res.status()).toBe(401);
  });

  test('صفحه داشبورد با توکن معتبر بدون هدایت به ورود باز می‌شود', async ({
    page,
    request,
  }) => {
    const session = await loginAs(request, 'ADMIN');
    activeToken = session.token;

    await page.addInitScript((jwt: string) => {
      window.localStorage.setItem('barino_token', jwt);
    }, session.token);

    await page.goto('/dashboard.html');
    await expect(page).toHaveURL(/dashboard\.html/);
  });
});
