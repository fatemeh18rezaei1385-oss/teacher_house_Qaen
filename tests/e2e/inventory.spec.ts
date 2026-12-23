import { expect, test } from '@playwright/test';
import {
  authHeaders,
  loginAs,
  logout,
  safeCleanup,
  uniqueLabel,
} from './helpers/auth';

test.describe('انبارداری (Inventory)', () => {
  let adminToken: string;
  let createdItemId: string | undefined;

  test.beforeEach(async ({ request }) => {
    const session = await loginAs(request, 'ADMIN');
    adminToken = session.token;
    createdItemId = undefined;
  });

  test.afterEach(async ({ request }) => {
    if (createdItemId) {
      await safeCleanup(
        request,
        adminToken,
        'DELETE',
        `/api/inventory/${createdItemId}`
      );
    }
    await logout(request, adminToken);
  });

  test('مدیریت کالا، تراکنش ورود/خروج، جلوگیری از موجودی منفی (۴۰۹)، فیلتر کمبود و حذف نرم', async ({
    request,
  }) => {
    const itemName = uniqueLabel('e2e-item');
    const createRes = await request.post('/api/inventory', {
      headers: authHeaders(adminToken),
      data: {
        name: itemName,
        unit: 'بسته',
        current_stock: 5,
        min_stock: 4,
      },
    });
    expect(createRes.status()).toBe(201);
    const item = await createRes.json();
    createdItemId = item.id;
    expect(item.current_stock).toBe(5);
    expect(item.is_active).toBe(true);

    // ورود ۳ بسته -> موجودی ۸
    const inRes = await request.post('/api/inventory/transactions', {
      headers: authHeaders(adminToken),
      data: {
        item_id: item.id,
        transaction_type: 'in',
        quantity: 3,
        description: 'ورود تست E2E',
      },
    });
    expect(inRes.status()).toBe(201);
    const inBody = await inRes.json();
    expect(inBody.item.current_stock).toBe(8);

    // خروج ۵ بسته -> موجودی ۳ (زیر حد هشدار ۴)
    const outRes = await request.post('/api/inventory/transactions', {
      headers: authHeaders(adminToken),
      data: {
        item_id: item.id,
        transaction_type: 'out',
        quantity: 5,
        description: 'خروج تست E2E',
      },
    });
    expect(outRes.status()).toBe(201);
    const outBody = await outRes.json();
    expect(outBody.item.current_stock).toBe(3);

    // تلاش برای خروج بیشتر از موجودی -> ۴۰۹
    const overflowRes = await request.post('/api/inventory/transactions', {
      headers: authHeaders(adminToken),
      data: {
        item_id: item.id,
        transaction_type: 'out',
        quantity: 99,
        description: 'خروج نامجاز',
      },
    });
    expect(overflowRes.status()).toBe(409);

    // بررسی فیلتر کمبود موجودی
    const lowStockRes = await request.get('/api/inventory?low_stock=true', {
      headers: authHeaders(adminToken),
    });
    expect(lowStockRes.status()).toBe(200);
    const lowItems = await lowStockRes.json();
    expect(lowItems.some((entry: { id: string }) => entry.id === item.id)).toBeTruthy();

    // دریافت لیست تراکنش‌های کالا
    const txListRes = await request.get(`/api/inventory/${item.id}/transactions`, {
      headers: authHeaders(adminToken),
    });
    expect(txListRes.status()).toBe(200);
    const txList = await txListRes.json();
    expect(txList.length).toBeGreaterThanOrEqual(2);

    // حذف نرم کالا
    const delRes = await request.delete(`/api/inventory/${item.id}`, {
      headers: authHeaders(adminToken),
    });
    expect(delRes.status()).toBe(200);
    createdItemId = undefined;
  });
});
