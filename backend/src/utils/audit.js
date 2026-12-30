const SENSITIVE_PATTERN = /password|secret|token|hash|cookie|authorization/i;

function sanitizeAuditValue(value, depth = 0) {
  if (depth > 4 || value === null || value === undefined) {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeAuditValue(item, depth + 1));
  }
  if (typeof value === 'object') {
    const result = {};
    for (const [key, val] of Object.entries(value)) {
      result[key] = SENSITIVE_PATTERN.test(key) ? '[REDACTED]' : sanitizeAuditValue(val, depth + 1);
    }
    return result;
  }
  return value;
}

/**
 * Inserts an immutable audit log record using the active DB connection or pool.
 */
export async function recordAuditLog(
  executor,
  { adminUserId = null, action, entityType, entityId = null, details = null, ipAddress = null }
) {
  const payloadJson = details ? JSON.stringify(sanitizeAuditValue(details)) : null;
  await executor.execute(
    `INSERT INTO audit_logs (admin_user_id, action, entity_type, entity_id, details_json, ip_address)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [adminUserId, action, entityType, entityId, payloadJson, ipAddress]
  );
}
