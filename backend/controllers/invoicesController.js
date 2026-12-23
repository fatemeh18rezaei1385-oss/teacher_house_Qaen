import crypto from 'node:crypto';
import { query, withTransaction } from '../db.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  PAYMENT_METHOD_DB_TO_API,
  fetchOpenCustomerRecords,
  resolvePaymentMethod,
  searchOpenCustomers,
} from '../services/invoiceService.js';
import { recordAuditLog } from '../utils/audit.js';
import { getTodayJalali, parseReservationDate } from '../utils/jalaliDate.js';
import { normalizeDigits } from '../utils/normalizeDigits.js';

function generateInvoiceNumber(jalaliDate) {
  const datePart = jalaliDate.replaceAll('/', '');
  const randomSuffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `INV-${datePart}-${randomSuffix}`;
}

function parseChequeDetails(body, expectedAmount) {
  const source = body.cheque && typeof body.cheque === 'object' ? body.cheque : body;
  const rawNumber = normalizeDigits(source.cheque_number ?? '').trim();
  const bankName = typeof source.bank_name === 'string' ? source.bank_name.trim() : '';
  const dueDate = parseReservationDate(source.due_date);

  if (!/^\d+$/.test(rawNumber)) {
    throw new AppError('شماره چک باید فقط شامل ارقام باشد.', 400, 'VALIDATION_ERROR');
  }

  if (bankName.length < 2 || bankName.length > 80) {
    throw new AppError('نام بانک صادرکننده چک الزامی است.', 400, 'VALIDATION_ERROR');
  }

  if (!dueDate) {
    throw new AppError(
      'تاریخ سررسید چک (due_date) نامعتبر است. از YYYY/MM/DD شمسی یا YYYY-MM-DD میلادی استفاده کنید.',
      400,
      'VALIDATION_ERROR'
    );
  }

  let amount = expectedAmount;
  if (source.amount !== undefined && source.amount !== null && source.amount !== '') {
    const normalizedAmt =
      typeof source.amount === 'number'
        ? String(source.amount)
        : normalizeDigits(source.amount).trim();
    if (!/^\d+$/.test(normalizedAmt)) {
      throw new AppError('مبلغ چک باید عدد صحیح مثبت باشد.', 400, 'VALIDATION_ERROR');
    }
    amount = Number(normalizedAmt);
  }

  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new AppError('مبلغ چک باید عدد صحیح مثبت باشد.', 400, 'VALIDATION_ERROR');
  }

  return {
    chequeNumber: rawNumber.slice(0, 40),
    bankName,
    dueDateJalali: dueDate.jalali,
    dueDateGregorian: dueDate.gregorian,
    amount,
  };
}

/**
 * GET /api/invoices/search?q=...
 * جستجوی مشتری با نام یا شماره تماس و بازگرداندن تمام سوابق باز
 */
export async function searchInvoices(req, res, next) {
  try {
    const results = await searchOpenCustomers(req.query?.q);
    return res.status(200).json(results);
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/invoices/preview
 * پیش‌نمایش فاکتور یکپارچه مشتری بدون ذخیره در پایگاه داده
 */
export async function previewInvoice(req, res, next) {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const recordSet = await fetchOpenCustomerRecords({
      customerName: body.customer_name,
      customerPhone: body.customer_phone,
      lockForUpdate: false,
    });

    if (recordSet.items.length === 0) {
      throw new AppError(
        'هیچ سابقه فعال یا سفارش تسویه‌نشده‌ای برای این مشتری یافت نشد.',
        404,
        'NOT_FOUND'
      );
    }

    return res.status(200).json({
      customer_name: recordSet.customer_name,
      customer_phone: recordSet.customer_phone,
      is_cultural: recordSet.is_cultural,
      base_amount: recordSet.base_amount,
      cultural_discount_amount: recordSet.cultural_discount_amount,
      manual_discount_amount: recordSet.manual_discount_amount,
      discount_amount: recordSet.discount_amount,
      final_amount: recordSet.final_amount,
      items: recordSet.items,
      counts: {
        reservations: recordSet.reservations.length,
        food_orders: recordSet.food_orders.length,
        catering_orders: recordSet.catering_orders.length,
        ceremonies: recordSet.ceremonies.length,
      },
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/invoices/settle
 * تسویه اتمیک فاکتور یکپارچه (BEGIN / COMMIT / ROLLBACK) همراه با ثبت چک، آزادسازی سوئیت به cleaning و audit_logs
 */
export async function settleInvoice(req, res, next) {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const { dbValue: paymentMethodDb, apiValue: paymentMethodApi } = resolvePaymentMethod(
      body.payment_method
    );
    const paymentNote =
      typeof body.payment_reference === 'string' && body.payment_reference.trim().length > 0
        ? body.payment_reference.trim().slice(0, 500)
        : null;

    const todayJalali = getTodayJalali();

    const settled = await withTransaction(async (client) => {
      const recordSet = await fetchOpenCustomerRecords({
        client,
        customerName: body.customer_name,
        customerPhone: body.customer_phone,
        lockForUpdate: true,
      });

      if (recordSet.items.length === 0) {
        throw new AppError(
          'هیچ سابقه فعال یا سفارش تسویه‌نشده‌ای برای تسویه یافت نشد.',
          404,
          'NOT_FOUND'
        );
      }

      const chequeDetails =
        paymentMethodDb === 'cheque' ? parseChequeDetails(body, recordSet.final_amount) : null;

      const invoiceNumber = generateInvoiceNumber(todayJalali);

      const { rows: invoiceRows } = await client.query(
        `INSERT INTO invoices (
           invoice_number, customer_name, phone, is_cultural,
           base_amount, discount_amount, total_amount,
           payment_method, payment_note, status,
           issued_date_jalali, issued_at, paid_at, settled_by
         )
         VALUES (
           $1, $2, $3, $4,
           $5, $6, $7,
           $8, $9, 'paid',
           $10, NOW(), NOW(), $11
         )
         RETURNING id, invoice_number, total_amount`,
        [
          invoiceNumber,
          recordSet.customer_name,
          recordSet.customer_phone,
          recordSet.is_cultural,
          recordSet.base_amount,
          recordSet.discount_amount,
          recordSet.final_amount,
          paymentMethodDb,
          paymentNote,
          todayJalali,
          req.user.id,
        ]
      );

      const invoice = invoiceRows[0];

      for (const item of recordSet.items) {
        await client.query(
          `INSERT INTO invoice_items (
             invoice_id, kind, source_id, description, sub_description,
             quantity_label, unit_price, discount_amount, total_price
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [
            invoice.id,
            item.kind,
            item.source_id,
            item.description,
            item.sub_description,
            item.quantity_label,
            item.unit_price,
            item.discount_amount,
            item.total_price,
          ]
        );
      }

      if (chequeDetails) {
        await client.query(
          `INSERT INTO cheques (
             invoice_id, cheque_number, bank_name,
             due_date_jalali, due_date_gregorian, amount,
             status, notes, created_by
           )
           VALUES ($1, $2, $3, $4, $5::date, $6, 'pending', $7, $8)`,
          [
            invoice.id,
            chequeDetails.chequeNumber,
            chequeDetails.bankName,
            chequeDetails.dueDateJalali,
            chequeDetails.dueDateGregorian,
            chequeDetails.amount,
            paymentNote,
            req.user.id,
          ]
        );
      }

      const reservationIds = recordSet.reservations.map((r) => r.id);
      const suiteIds = [...new Set(recordSet.reservations.map((r) => r.suite_id))];
      const foodOrderIds = recordSet.food_orders.map((f) => f.id);
      const cateringOrderIds = recordSet.catering_orders.map((c) => c.id);
      const ceremonyIds = recordSet.ceremonies.map((h) => h.id);

      if (reservationIds.length > 0) {
        await client.query(
          `UPDATE reservations
           SET status = 'settled',
               settled_at = NOW(),
               checked_out_at = COALESCE(checked_out_at, NOW()),
               invoice_id = $1
           WHERE id = ANY($2::uuid[])`,
          [invoice.id, reservationIds]
        );
      }

      if (suiteIds.length > 0) {
        await client.query(
          `UPDATE suites
           SET status = 'cleaning'
           WHERE id = ANY($1::smallint[])`,
          [suiteIds]
        );
      }

      if (foodOrderIds.length > 0) {
        await client.query(
          `UPDATE food_orders
           SET is_settled = TRUE,
               invoice_id = $1
           WHERE id = ANY($2::uuid[])`,
          [invoice.id, foodOrderIds]
        );
      }

      if (cateringOrderIds.length > 0) {
        await client.query(
          `UPDATE catering_orders
           SET is_settled = TRUE,
               invoice_id = $1
           WHERE id = ANY($2::uuid[])`,
          [invoice.id, cateringOrderIds]
        );
      }

      if (ceremonyIds.length > 0) {
        await client.query(
          `UPDATE ceremonies
           SET is_settled = TRUE,
               status = 'settled',
               invoice_id = $1
           WHERE id = ANY($2::uuid[])`,
          [invoice.id, ceremonyIds]
        );
      }

      await recordAuditLog({
        client,
        req,
        actorUserId: req.user.id,
        action: 'INVOICE_SETTLED',
        entityType: 'invoices',
        entityId: invoice.id,
        beforeJson: {
          reservation_ids: reservationIds,
          suite_ids: suiteIds,
          food_order_ids: foodOrderIds,
          catering_order_ids: cateringOrderIds,
          ceremony_ids: ceremonyIds,
          status: 'open',
        },
        afterJson: {
          invoice_number: invoice.invoice_number,
          payment_method: paymentMethodApi,
          base_amount: recordSet.base_amount,
          discount_amount: recordSet.discount_amount,
          final_amount: Number(invoice.total_amount),
          suites_moved_to_cleaning: suiteIds,
          status: 'paid',
          cheque: chequeDetails
            ? {
                cheque_number: chequeDetails.chequeNumber,
                bank_name: chequeDetails.bankName,
                due_date: chequeDetails.dueDateJalali,
                amount: chequeDetails.amount,
              }
            : null,
        },
      });

      return {
        invoice_id: invoice.id,
        invoice_number: invoice.invoice_number,
        final_amount: Number(invoice.total_amount),
        payment_method: paymentMethodApi,
        suites_moved_to_cleaning: suiteIds,
      };
    });

    return res.status(201).json(settled);
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/invoices/paid?from=...&to=...
 * لیست فاکتورهای تسویه‌شده با فیلتر اختیاری بازه تاریخ شمسی/میلادی
 */
export async function listPaidInvoices(req, res, next) {
  try {
    const conditions = [`status = 'paid'`, `deleted_at IS NULL`];
    const params = [];

    let fromParsed = null;
    let toParsed = null;

    if (req.query?.from !== undefined) {
      fromParsed = parseReservationDate(req.query.from);
      if (!fromParsed) {
        throw new AppError(
          'فرمت from نامعتبر است. از YYYY/MM/DD (شمسی) یا YYYY-MM-DD (میلادی) استفاده کنید.',
          400,
          'VALIDATION_ERROR'
        );
      }
      params.push(fromParsed.jalali);
      conditions.push(`issued_date_jalali >= $${params.length}`);
    }

    if (req.query?.to !== undefined) {
      toParsed = parseReservationDate(req.query.to);
      if (!toParsed) {
        throw new AppError(
          'فرمت to نامعتبر است. از YYYY/MM/DD (شمسی) یا YYYY-MM-DD (میلادی) استفاده کنید.',
          400,
          'VALIDATION_ERROR'
        );
      }
      params.push(toParsed.jalali);
      conditions.push(`issued_date_jalali <= $${params.length}`);
    }

    if (fromParsed && toParsed && fromParsed.jdn > toParsed.jdn) {
      throw new AppError(
        'تاریخ شروع (from) نمی‌تواند بعد از تاریخ پایان (to) باشد.',
        400,
        'VALIDATION_ERROR'
      );
    }

    const { rows } = await query(
      `SELECT
         id,
         invoice_number,
         customer_name,
         phone,
         base_amount,
         discount_amount,
         total_amount,
         payment_method,
         payment_note,
         issued_date_jalali,
         paid_at,
         created_at
       FROM invoices
       WHERE ${conditions.join(' AND ')}
       ORDER BY paid_at DESC NULLS LAST, created_at DESC`,
      params
    );

    const formatted = rows.map((row) => ({
      id: row.id,
      invoice_number: row.invoice_number,
      customer_name: row.customer_name,
      customer_phone: row.phone || null,
      base_amount: Number(row.base_amount),
      discount_amount: Number(row.discount_amount),
      final_amount: Number(row.total_amount),
      payment_method: PAYMENT_METHOD_DB_TO_API[row.payment_method] || row.payment_method,
      payment_reference: row.payment_note || null,
      payment_date: row.issued_date_jalali,
      paid_at: row.paid_at,
      created_at: row.created_at,
    }));

    return res.status(200).json(formatted);
  } catch (err) {
    return next(err);
  }
}
