import { query } from '../db.js';
import { PAYMENT_METHOD_DB_TO_API } from './invoiceService.js';

/**
 * محاسبه گزارش روزانه با توابع تجمیع PostgreSQL (SUM, COUNT).
 * @param {{ jalali: string, gregorian: string }} targetDate
 * @param {{ includeNetProfit: boolean }} options
 */
export async function getDailyReportData(targetDate, { includeNetProfit }) {
  const [
    invoiceAggRes,
    costAggRes,
    settledInvoicesRes,
    activeReservationsRes,
  ] = await Promise.all([
    query(
      `SELECT
         COALESCE(SUM(total_amount), 0) AS revenue,
         COUNT(*)::int AS settled_count
       FROM invoices
       WHERE status = 'paid'
         AND deleted_at IS NULL
         AND issued_date_jalali = $1`,
      [targetDate.jalali]
    ),
    query(
      `SELECT COALESCE(SUM(amount), 0) AS total_costs
       FROM costs
       WHERE deleted_at IS NULL
         AND cost_date_jalali = $1`,
      [targetDate.jalali]
    ),
    query(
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
       WHERE status = 'paid'
         AND deleted_at IS NULL
         AND issued_date_jalali = $1
       ORDER BY paid_at DESC NULLS LAST, created_at DESC`,
      [targetDate.jalali]
    ),
    query(
      `SELECT
         r.id,
         r.suite_id,
         s.name AS suite_name,
         r.customer_name,
         r.phone,
         r.is_cultural,
         r.check_in_jalali,
         r.check_out_jalali,
         r.nights,
         r.total_price,
         r.status
       FROM reservations r
       LEFT JOIN suites s ON s.id = r.suite_id
       WHERE r.status IN ('active', 'checked_out')
         AND daterange(r.check_in_gregorian, r.check_out_gregorian, '[)') @> $1::date
       ORDER BY r.suite_id ASC`,
      [targetDate.gregorian]
    ),
  ]);

  const revenue = Number(invoiceAggRes.rows[0]?.revenue || 0);
  const settledCount = Number(invoiceAggRes.rows[0]?.settled_count || 0);
  const costs = Number(costAggRes.rows[0]?.total_costs || 0);
  const netProfit = revenue - costs;

  const settledInvoices = settledInvoicesRes.rows.map((row) => ({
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

  const activeReservationsList = activeReservationsRes.rows.map((row) => ({
    id: row.id,
    suite_id: row.suite_id,
    suite_name: row.suite_name || `سوئیت ${row.suite_id}`,
    guest_name: row.customer_name,
    guest_phone: row.phone,
    is_cultural: Boolean(row.is_cultural),
    check_in_date: row.check_in_jalali,
    check_out_date: row.check_out_jalali,
    nights_count: Number(row.nights),
    final_amount: Number(row.total_price),
    status: row.status,
  }));

  const result = {
    date: targetDate.jalali,
    revenue,
    costs,
    settled_count: settledCount,
    active_reservations: activeReservationsList.length,
    settled_invoices: settledInvoices,
    active_reservations_list: activeReservationsList,
  };

  if (includeNetProfit) {
    result.net_profit = netProfit;
  }

  return result;
}

/**
 * محاسبه گزارش ماهانه/بازه‌ای با تجمیع SQL و تفکیک روزانه (GROUP BY).
 * @param {{ jalali: string, gregorian: string }} fromDate
 * @param {{ jalali: string, gregorian: string }} toDate
 */
export async function getMonthlyReportData(fromDate, toDate) {
  const [
    invoiceTotalRes,
    costTotalRes,
    invoiceDailyRes,
    costDailyRes,
  ] = await Promise.all([
    query(
      `SELECT
         COALESCE(SUM(total_amount), 0) AS total_revenue,
         COUNT(*)::int AS settled_count
       FROM invoices
       WHERE status = 'paid'
         AND deleted_at IS NULL
         AND issued_date_jalali >= $1
         AND issued_date_jalali <= $2`,
      [fromDate.jalali, toDate.jalali]
    ),
    query(
      `SELECT COALESCE(SUM(amount), 0) AS total_costs
       FROM costs
       WHERE deleted_at IS NULL
         AND cost_date_jalali >= $1
         AND cost_date_jalali <= $2`,
      [fromDate.jalali, toDate.jalali]
    ),
    query(
      `SELECT
         issued_date_jalali AS date,
         COALESCE(SUM(total_amount), 0) AS revenue,
         COUNT(*)::int AS settled_count
       FROM invoices
       WHERE status = 'paid'
         AND deleted_at IS NULL
         AND issued_date_jalali >= $1
         AND issued_date_jalali <= $2
       GROUP BY issued_date_jalali
       ORDER BY issued_date_jalali ASC`,
      [fromDate.jalali, toDate.jalali]
    ),
    query(
      `SELECT
         cost_date_jalali AS date,
         COALESCE(SUM(amount), 0) AS costs
       FROM costs
       WHERE deleted_at IS NULL
         AND cost_date_jalali >= $1
         AND cost_date_jalali <= $2
       GROUP BY cost_date_jalali
       ORDER BY cost_date_jalali ASC`,
      [fromDate.jalali, toDate.jalali]
    ),
  ]);

  const totalRevenue = Number(invoiceTotalRes.rows[0]?.total_revenue || 0);
  const settledCount = Number(invoiceTotalRes.rows[0]?.settled_count || 0);
  const totalCosts = Number(costTotalRes.rows[0]?.total_costs || 0);
  const netProfit = totalRevenue - totalCosts;

  const dailyMap = new Map();

  for (const row of invoiceDailyRes.rows) {
    dailyMap.set(row.date, {
      date: row.date,
      revenue: Number(row.revenue),
      costs: 0,
      net_profit: Number(row.revenue),
      settled_count: Number(row.settled_count),
    });
  }

  for (const row of costDailyRes.rows) {
    const existing = dailyMap.get(row.date) || {
      date: row.date,
      revenue: 0,
      costs: 0,
      net_profit: 0,
      settled_count: 0,
    };
    existing.costs = Number(row.costs);
    existing.net_profit = existing.revenue - existing.costs;
    dailyMap.set(row.date, existing);
  }

  const dailyBreakdown = Array.from(dailyMap.values()).sort((a, b) =>
    a.date.localeCompare(b.date)
  );

  return {
    from: fromDate.jalali,
    to: toDate.jalali,
    total_revenue: totalRevenue,
    total_costs: totalCosts,
    net_profit: netProfit,
    settled_count: settledCount,
    daily_breakdown: dailyBreakdown,
  };
}
