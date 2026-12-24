import { withTransaction } from '../db.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  getDailyReportData,
  getMonthlyReportData,
} from '../services/reportService.js';
import { recordAuditLog } from '../utils/audit.js';
import { getTodayJalali, parseReservationDate } from '../utils/jalaliDate.js';

/**
 * GET /api/reports/daily?date=YYYY-MM-DD (یا شمسی YYYY/MM/DD)
 * گزارش روزانه شامل درآمد، هزینه، سود خالص (فقط برای ADMIN)، تعداد تسویه‌ها و لیست‌های مرتبط
 */
export async function getDailyReport(req, res, next) {
  try {
    const rawDate = req.query?.date !== undefined ? req.query.date : getTodayJalali();
    const targetDate = parseReservationDate(rawDate);

    if (!targetDate) {
      throw new AppError(
        'فرمت تاریخ (date) نامعتبر است. از YYYY/MM/DD (شمسی) یا YYYY-MM-DD (میلادی) استفاده کنید.',
        400,
        'VALIDATION_ERROR'
      );
    }

    const report = await getDailyReportData(targetDate, {
      includeNetProfit: req.user.role === 'ADMIN',
    });

    return res.status(200).json(report);
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/reports/monthly?from=...&to=...
 * گزارش تجمیعی بازه زمانی همراه با تفکیک روزانه (فقط ADMIN)
 */
export async function getMonthlyReport(req, res, next) {
  try {
    const fromParsed = parseReservationDate(req.query?.from);
    const toParsed = parseReservationDate(req.query?.to);

    if (!fromParsed || !toParsed) {
      throw new AppError(
        'پارامترهای from و to الزامی و باید تاریخ معتبر (شمسی یا میلادی) باشند.',
        400,
        'VALIDATION_ERROR'
      );
    }

    if (fromParsed.jdn > toParsed.jdn) {
      throw new AppError(
        'تاریخ شروع (from) نمی‌تواند بعد از تاریخ پایان (to) باشد.',
        400,
        'VALIDATION_ERROR'
      );
    }

    const report = await getMonthlyReportData(fromParsed, toParsed);
    return res.status(200).json(report);
  } catch (err) {
    return next(err);
  }
}

/**
 * DELETE /api/reports/daily/:date
 * حذف نرم گزارش روزانه (فاکتورهای تسویه‌شده و هزینه‌های همان روز) تا سود خالص صفر شود — فقط ADMIN
 */
export async function deleteDailyReport(req, res, next) {
  try {
    const targetDate = parseReservationDate(req.params.date);
    if (!targetDate) {
      throw new AppError(
        'فرمت تاریخ نامعتبر است. از YYYY-MM-DD (میلادی) یا تاریخ شمسی کدگذاری‌شده استفاده کنید.',
        400,
        'VALIDATION_ERROR'
      );
    }

    const reason =
      typeof req.body?.reason === 'string' && req.body.reason.trim().length > 0
        ? req.body.reason.trim().slice(0, 500)
        : 'پاک کردن گزارش و سود خالص روزانه توسط مدیر';

    const summary = await withTransaction(async (client) => {
      const { rows: invoiceStatsRows } = await client.query(
        `SELECT
           COUNT(*)::int AS removed_count,
           COALESCE(SUM(total_amount), 0) AS removed_revenue
         FROM invoices
         WHERE status = 'paid'
           AND deleted_at IS NULL
           AND issued_date_jalali = $1`,
        [targetDate.jalali]
      );

      const { rows: costStatsRows } = await client.query(
        `SELECT
           COUNT(*)::int AS removed_count,
           COALESCE(SUM(amount), 0) AS removed_costs
         FROM costs
         WHERE deleted_at IS NULL
           AND cost_date_jalali = $1`,
        [targetDate.jalali]
      );

      const removedCount = Number(invoiceStatsRows[0]?.removed_count || 0);
      const removedRevenue = Number(invoiceStatsRows[0]?.removed_revenue || 0);
      const removedCostsCount = Number(costStatsRows[0]?.removed_count || 0);
      const removedCostsAmount = Number(costStatsRows[0]?.removed_costs || 0);

      if (removedCount > 0) {
        await client.query(
          `UPDATE invoices
           SET deleted_at = NOW()
           WHERE status = 'paid'
             AND deleted_at IS NULL
             AND issued_date_jalali = $1`,
          [targetDate.jalali]
        );
      }

      if (removedCostsCount > 0) {
        await client.query(
          `UPDATE costs
           SET deleted_at = NOW()
           WHERE deleted_at IS NULL
             AND cost_date_jalali = $1`,
          [targetDate.jalali]
        );
      }

      await recordAuditLog({
        client,
        req,
        actorUserId: req.user.id,
        action: 'REPORT_DAILY_DELETED',
        entityType: 'reports',
        entityId: targetDate.jalali,
        beforeJson: {
          date: targetDate.jalali,
          invoice_count: removedCount,
          revenue: removedRevenue,
          cost_count: removedCostsCount,
          costs: removedCostsAmount,
          net_profit: removedRevenue - removedCostsAmount,
        },
        afterJson: {
          soft_deleted: true,
          net_profit: 0,
          reason,
        },
      });

      return { removedCount, removedRevenue, removedCostsCount, removedCostsAmount };
    });

    return res.status(200).json({
      date: targetDate.jalali,
      archived_removed_count: summary.removedCount,
      archived_removed_costs_count: summary.removedCostsCount,
      net_profit: 0,
      message: 'گزارش و سود خالص روز مورد نظر با موفقیت صفر شد.',
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * DELETE /api/reports/all
 * حذف نرم کل تاریخچه فاکتورهای تسویه‌شده — فقط ADMIN و با تأیید صریح { confirm: true }
 */
export async function deleteAllReports(req, res, next) {
  try {
    if (req.body?.confirm !== true) {
      throw new AppError(
        'برای حذف کل تاریخچه گزارش‌ها، ارسال { "confirm": true } در بدنه درخواست الزامی است.',
        400,
        'CONFIRMATION_REQUIRED'
      );
    }

    const reason =
      typeof req.body?.reason === 'string' && req.body.reason.trim().length > 0
        ? req.body.reason.trim().slice(0, 500)
        : 'پاک‌سازی کامل تاریخچه گزارش‌ها توسط مدیر';

    const summary = await withTransaction(async (client) => {
      const { rows: statsRows } = await client.query(
        `SELECT
           COUNT(*)::int AS removed_count,
           COALESCE(SUM(total_amount), 0) AS removed_revenue
         FROM invoices
         WHERE status = 'paid'
           AND deleted_at IS NULL`
      );

      const removedCount = Number(statsRows[0]?.removed_count || 0);
      const removedRevenue = Number(statsRows[0]?.removed_revenue || 0);

      if (removedCount > 0) {
        await client.query(
          `UPDATE invoices
           SET deleted_at = NOW()
           WHERE status = 'paid'
             AND deleted_at IS NULL`
        );
      }

      await recordAuditLog({
        client,
        req,
        actorUserId: req.user.id,
        action: 'REPORT_ALL_DELETED',
        entityType: 'invoices',
        entityId: 'ALL',
        beforeJson: {
          count: removedCount,
          revenue: removedRevenue,
        },
        afterJson: {
          soft_deleted: true,
          reason,
        },
      });

      return { removedCount, removedRevenue };
    });

    return res.status(200).json({
      archived_removed_count: summary.removedCount,
      message: 'کل تاریخچه گزارش‌ها با موفقیت حذف نرم شد.',
    });
  } catch (err) {
    return next(err);
  }
}
