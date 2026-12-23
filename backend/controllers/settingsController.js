import { withTransaction } from '../db.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  getAllSettings,
  getSettingByKey,
  upsertSetting,
  validateBulkSettingsPayload,
  validateSettingKey,
} from '../services/settingsService.js';
import { recordAuditLog } from '../utils/audit.js';

/**
 * GET /api/settings
 * دریافت تمام تنظیمات سامانه.
 * خروجی پیش‌فرض: { key: value, ... }
 * با ?format=array: آرایه‌ای از { key, value, updated_at }
 */
export async function listSettings(req, res, next) {
  try {
    const settingsList = await getAllSettings();

    if (req.query?.format === 'array') {
      return res.status(200).json(
        settingsList.map(({ key, value, updated_at }) => ({
          key,
          value,
          updated_at,
        }))
      );
    }

    const settingsMap = {};
    for (const item of settingsList) {
      settingsMap[item.key] = item.value;
    }

    return res.status(200).json(settingsMap);
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/settings/:key
 * دریافت یک تنظیم خاص بر اساس کلید
 */
export async function getSetting(req, res, next) {
  try {
    const key = validateSettingKey(req.params.key);
    const setting = await getSettingByKey(key);

    if (!setting) {
      throw new AppError(`تنظیم با کلید "${key}" یافت نشد.`, 404, 'NOT_FOUND');
    }

    return res.status(200).json({
      key: setting.key,
      value: setting.value,
      description: setting.description,
      version: setting.version,
      updated_at: setting.updated_at,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * PUT /api/settings/:key (فقط ADMIN)
 * به‌روزرسانی یا ایجاد یک تنظیم (UPSERT) و ثبت لاگ در audit_logs
 */
export async function updateSetting(req, res, next) {
  try {
    const key = validateSettingKey(req.params.key);

    if (!req.body || !Object.prototype.hasOwnProperty.call(req.body, 'value')) {
      throw new AppError('ارسال فیلد value در بدنه درخواست الزامی است.', 400, 'VALIDATION_ERROR');
    }

    const result = await withTransaction(async (client) => {
      const { before, after } = await upsertSetting({
        client,
        key,
        value: req.body.value,
        userId: req.user.id,
      });

      await recordAuditLog({
        client,
        req,
        actorUserId: req.user.id,
        action: before ? 'SETTING_UPDATED' : 'SETTING_CREATED',
        entityType: 'settings',
        entityId: key,
        beforeJson: before
          ? { key: before.key, value: before.value, version: before.version }
          : null,
        afterJson: { key: after.key, value: after.value, version: after.version },
      });

      return after;
    });

    return res.status(200).json({
      key: result.key,
      value: result.value,
      description: result.description,
      version: result.version,
      updated_at: result.updated_at,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * PUT /api/settings (فقط ADMIN)
 * به‌روزرسانی گروهی تنظیمات در یک تراکنش اتمیک و ثبت لاگ در audit_logs
 */
export async function bulkUpdateSettings(req, res, next) {
  try {
    if (!req.body || !Object.prototype.hasOwnProperty.call(req.body, 'settings')) {
      throw new AppError(
        'ارسال فیلد settings در بدنه درخواست الزامی است.',
        400,
        'VALIDATION_ERROR'
      );
    }

    const entries = validateBulkSettingsPayload(req.body.settings);

    const updatedMap = await withTransaction(async (client) => {
      const beforeSnapshot = {};
      const afterSnapshot = {};

      for (const entry of entries) {
        const { before, after } = await upsertSetting({
          client,
          key: entry.key,
          value: entry.rawValue,
          userId: req.user.id,
        });
        beforeSnapshot[entry.key] = before ? before.value : null;
        afterSnapshot[entry.key] = after.value;
      }

      await recordAuditLog({
        client,
        req,
        actorUserId: req.user.id,
        action: 'SETTINGS_BULK_UPDATED',
        entityType: 'settings',
        entityId: 'BULK',
        beforeJson: beforeSnapshot,
        afterJson: afterSnapshot,
      });

      return afterSnapshot;
    });

    return res.status(200).json(updatedMap);
  } catch (err) {
    return next(err);
  }
}
