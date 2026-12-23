import { expect, test } from '@playwright/test';
import {
  authHeaders,
  futureDateRange,
  loginAs,
  logout,
  safeCleanup,
  todayGregorian,
  uniqueLabel,
  uniquePhone,
} from './helpers/auth';

test.describe('فاکتور و تسویه (Invoices)', () => {
  let adminToken: string;
  let openReservationIds: string[] = [];
  let touchedSuiteIds: number[] = [];

  test.beforeEach(async ({ request }) => {
    const session = await loginAs(request, 'ADMIN');
    adminToken = session.token;
    openReservationIds = [];
    touchedSuiteIds = [];
  });

  test.afterEach(async ({ request }) => {
    for (const id of openReservationIds) {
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

  test('پیش‌نمایش فاکتور و تسویه نقدی (cash)', async ({ request }) => {
    const suiteId = 10;
    const customerName = uniqueLabel('مشتری-نقدی');
    const customerPhone = uniquePhone();
    const dates = futureDateRange(300, 1);

    const createRes = await request.post('/api/reservations', {
      headers: authHeaders(adminToken),
      data: {
        suite_id: suiteId,
        guest_name: customerName,
        guest_phone: customerPhone,
        ...dates,
        is_cultural: false,
      },
    });
    expect(createRes.status()).toBe(201);
    const reservation = await createRes.json();
    openReservationIds.push(reservation.id);
    touchedSuiteIds.push(suiteId);

    const searchRes = await request.get(
      `/api/invoices/search?q=${encodeURIComponent(customerPhone)}`,
      { headers: authHeaders(adminToken) }
    );
    expect(searchRes.status()).toBe(200);

    const previewRes = await request.post('/api/invoices/preview', {
      headers: authHeaders(adminToken),
      data: {
        customer_name: customerName,
        customer_phone: customerPhone,
      },
    });
    expect(previewRes.status()).toBe(200);
    const preview = await previewRes.json();
    expect(preview.final_amount).toBeGreaterThan(0);
    expect(preview.counts.reservations).toBeGreaterThanOrEqual(1);

    const settleRes = await request.post('/api/invoices/settle', {
      headers: authHeaders(adminToken),
      data: {
        customer_name: customerName,
        customer_phone: customerPhone,
        payment_method: 'cash',
        payment_reference: 'E2E-CASH-REF',
      },
    });
    expect(settleRes.status()).toBe(201);
    const settled = await settleRes.json();
    expect(settled.invoice_id).toBeTruthy();
    expect(settled.payment_method).toBe('cash');
    expect(settled.final_amount).toBe(preview.final_amount);
    openReservationIds = openReservationIds.filter((id) => id !== reservation.id);
  });

  test('پیش‌نمایش فاکتور و تسویه با چک (cheque) و ثبت در لیست پرداخت‌شده‌ها', async ({
    request,
  }) => {
    const suiteId = 9;
    const customerName = uniqueLabel('مشتری-چک');
    const customerPhone = uniquePhone();
    const dates = futureDateRange(310, 1);

    const createRes = await request.post('/api/reservations', {
      headers: authHeaders(adminToken),
      data: {
        suite_id: suiteId,
        guest_name: customerName,
        guest_phone: customerPhone,
        ...dates,
        is_cultural: true,
      },
    });
    expect(createRes.status()).toBe(201);
    const reservation = await createRes.json();
    openReservationIds.push(reservation.id);
    touchedSuiteIds.push(suiteId);

    const previewRes = await request.post('/api/invoices/preview', {
      headers: authHeaders(adminToken),
      data: {
        customer_name: customerName,
        customer_phone: customerPhone,
      },
    });
    expect(previewRes.status()).toBe(200);
    const preview = await previewRes.json();

    const chequeNumber = String(Date.now()).slice(-10);
    const settleRes = await request.post('/api/invoices/settle', {
      headers: authHeaders(adminToken),
      data: {
        customer_name: customerName,
        customer_phone: customerPhone,
        payment_method: 'cheque',
        payment_reference: 'E2E-CHEQUE-REF',
        cheque: {
          cheque_number: chequeNumber,
          bank_name: 'بانک ملی',
          due_date: futureDateRange(30, 1).check_in_date,
          amount: preview.final_amount,
        },
      },
    });
    expect(settleRes.status()).toBe(201);
    const settled = await settleRes.json();
    expect(settled.payment_method).toBe('cheque');
    openReservationIds = openReservationIds.filter((id) => id !== reservation.id);

    const today = todayGregorian();
    const paidRes = await request.get(
      `/api/invoices/paid?from=${today}&to=${today}`,
      { headers: authHeaders(adminToken) }
    );
    expect(paidRes.status()).toBe(200);
    const paidList = await paidRes.json();
    expect(
      paidList.some((inv: { id: string }) => inv.id === settled.invoice_id)
    ).toBeTruthy();
  });
});
