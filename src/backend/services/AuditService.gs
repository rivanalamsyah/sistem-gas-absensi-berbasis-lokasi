/**
 * AuditService — Pencatatan Jejak Audit Terstandar & Penyaringan Data Sensitif
 */
var AuditService = (function () {
  var SENSITIVE_KEYS = ['password', 'currentPassword', 'newPassword', 'password_hash', 'password_salt', 'photoBase64', 'attachmentBase64', 'evidenceBase64', 'token'];

  function sanitizeObj_(val) {
    if (!val || typeof val !== 'object') return val;
    if (Array.isArray(val)) return val.map(sanitizeObj_);
    var out = {};
    Object.keys(val).forEach(function (k) {
      if (SENSITIVE_KEYS.indexOf(k) !== -1) {
        out[k] = '[REDACTED]';
      } else if (typeof val[k] === 'object' && val[k] !== null) {
        out[k] = sanitizeObj_(val[k]);
      } else {
        out[k] = val[k];
      }
    });
    return out;
  }

  function record(ctx, params) {
    try {
      var session = (ctx && ctx.session) || null;
      var beforeStr = params.before ? JSON.stringify(sanitizeObj_(params.before)).substring(0, 2000) : '';
      var afterStr = params.after ? JSON.stringify(sanitizeObj_(params.after)).substring(0, 2000) : '';
      var clientMeta = (ctx && ctx.clientMeta) ? JSON.stringify(ctx.clientMeta).substring(0, 200) : '';

      AuditLogRepository.insert({
        id: UuidUtil.generate(),
        timestamp: DateUtil.formatIso(new Date()),
        actor_user_id: session ? session.userId : (params.actorUserId || ''),
        actor_role: session ? session.roleCode : (params.actorRole || 'ANONYMOUS'),
        action: params.action,
        entity_type: params.entityType || '',
        entity_id: params.entityId || '',
        before_json: beforeStr,
        after_json: afterStr,
        status: params.status || 'SUCCESS',
        client_meta: clientMeta,
        correlation_id: (ctx && ctx.correlationId) || UuidUtil.generate()
      });
    } catch (err) {
      Logger.log('AuditService error: ' + err.message);
    }
  }

  return { record: record };
})();
