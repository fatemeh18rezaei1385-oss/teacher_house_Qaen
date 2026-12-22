import net from 'node:net';
import { query } from '../db.js';

function getSafeIp(req) {
  const candidate = typeof req?.ip === 'string' ? req.ip.trim() : '';
  if (!candidate) return null;
  const normalized = candidate.startsWith('::ffff:')
    ? candidate.slice(7)
    : candidate;
  return net.isIP(normalized) ? normalized : null;
}

/**
 * ثبت رویداد حسابرسی در جدول audit_logs.
 * اگر client تراکنش ارسال شود، لاگ داخل همان تراکنش ثبت می‌شود.
 */
export async function recordAuditLog({
  client = null,
  req = null,
  actorUserId = null,
  action,
  entityType,
  entityId = null,
  beforeJson = null,
  afterJson = null,
}) {
  const sql = `
    INSERT INTO audit_logs
      (actor_user_id, action, entity_type, entity_id, before_json, after_json, ip_address, user_agent)
    VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, $7::inet, $8)
  `;
  const params = [
    actorUserId,
    action,
    entityType,
    entityId !== null && entityId !== undefined ? String(entityId) : null,
    beforeJson ? JSON.stringify(beforeJson) : null,
    afterJson ? JSON.stringify(afterJson) : null,
    getSafeIp(req),
    typeof req?.headers?.['user-agent'] === 'string'
      ? req.headers['user-agent'].slice(0, 500)
      : null,
  ];

  try {
    if (client) {
      await client.query(sql, params);
    } else {
      await query(sql, params);
    }
  } catch (err) {
    console.error('[AUDIT] Failed to record audit event:', err.code || err.message);
  }
}
