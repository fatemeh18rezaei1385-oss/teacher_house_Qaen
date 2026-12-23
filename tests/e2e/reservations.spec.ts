import { expect, test } from '@playwright/test';
import {
  authHeaders,
  futureDateRange,
  loginAs,
  logout,
  safeCleanup,
  uniqueLabel,
  uniquePhone,
} from './helpers/auth';

test.describe('رزرو سوئیت (Reservations)', () => {
  let adminToken: string;
  let createdReservationIds: string[] = [];
  let touchedSuiteIds: number[] = [];

  test.beforeEach(async ({ request }) => {
    const session = await loginAs(request, 'ADMIN');
    adminToken = session.token;
    createdReservationIds = [];
    touchedSuiteIds = [];
  });

  test.afterEach(async ({ request }) => {
    for (const id of createdReservationIds) {
      await safeCleanup(
        request,
        adminToken,
        'DELETE',
        `/api/reservations/${id}`
      );
    }
    for (const suiteId of touchedSuiteIds) {
      await request
        .put(`/api/suites/${suiteId}/status`, {
          headers: authHeaders(adminToken),
          data: { status: 'empty' },
        })
        .catch(() => undefined);
    }
    await logout(request, adminToken);
  });

  test('ثبت رزرو جدید و جلوگیری از رزرو تکراری/متداخل (۴۰۹)', async ({
    request,
  }) => {
    const suiteId = 13;
    const dates = futureDateRange(240, 2);

    const firstRes = await request.post('/api/reservations', {
      headers: authHeaders(adminToken),
      data: {
        suite_id: suiteId,
        guest_name: uniqueLabel('مهمان-اول'),
        guest_phone: uniquePhone(),
        ...dates,
        is_cultural: true,
      },
    });
    expect(firstRes.status()).toBe(201);
    const created = await firstRes.json();
    createdReservationIds.push(created.id);
    touchedSuiteIds.push(suiteId);
    expect(created.status).toBe('active');
    expect(created.nights_count).toBe(2);
    expect(created.final_amount).toBeGreaterThan(0);

    // رزرو هم‌زمان در همان سوئیت و بازه تاریخی باید ۴۰۹ برگرداند
    const overlapRes = await request.post('/api/reservations', {
      headers: authHeaders(adminToken),
      data: {
        suite_id: suiteId,
        guest_name: uniqueLabel('مهمان-متداخل'),
        guest_phone: uniquePhone(),
        ...dates,
        is_cultural: false,
      },
    });
    expect(overlapRes.status()).toBe(409);
  });

  test('فرآیند check-in و check-out رزرو و انتقال سوئیت به وضعیت cleaning', async ({
    request,
  }) => {
    const suiteId = 12;
    const dates = futureDateRange(260, 1);

    const createRes = await request.post('/api/reservations', {
      headers: authHeaders(adminToken),
      data: {
        suite_id: suiteId,
        guest_name: uniqueLabel('مهمان-ورودخروج'),
        guest_phone: uniquePhone(),
        ...dates,
        is_cultural: false,
      },
    });
    expect(createRes.status()).toBe(201);
    const created = await createRes.json();
    createdReservationIds.push(created.id);
    touchedSuiteIds.push(suiteId);

    const checkInRes = await request.post(
      `/api/reservations/${created.id}/check-in`,
      { headers: authHeaders(adminToken) }
    );
    expect(checkInRes.status()).toBe(200);
    const checkedIn = await checkInRes.json();
    expect(checkedIn.status).toBe('checked_out');

    const checkOutRes = await request.post(
      `/api/reservations/${created.id}/check-out`,
      { headers: authHeaders(adminToken) }
    );
    expect(checkOutRes.status()).toBe(200);
    const checkedOut = await checkOutRes.json();
    expect(checkedOut.status).toBe('settled');

    const suiteRes = await request.get(`/api/suites/${suiteId}`, {
      headers: authHeaders(adminToken),
    });
    expect(suiteRes.status()).toBe(200);
    const suite = await suiteRes.json();
    expect(suite.status).toBe('cleaning');

    const endCleanRes = await request.post(
      `/api/suites/${suiteId}/end-cleaning`,
      { headers: authHeaders(adminToken) }
    );
    expect(endCleanRes.status()).toBe(200);
    const cleanedSuite = await endCleanRes.json();
    expect(cleanedSuite.status).toBe('empty');
  });
});
