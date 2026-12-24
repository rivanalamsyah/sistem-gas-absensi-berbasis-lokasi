/**
 * Pembentuk Envelope Respon API Terstandar
 */
var ResponseUtil = (function () {
  function ok(data, correlationId, pagination) {
    return {
      success: true,
      data: data !== undefined ? data : null,
      meta: {
        correlationId: correlationId || UuidUtil.generate(),
        serverTime: DateUtil.formatIso(new Date()),
        pagination: pagination || null
      },
      error: null
    };
  }

  function error(code, message, details, correlationId) {
    return {
      success: false,
      data: null,
      meta: {
        correlationId: correlationId || UuidUtil.generate(),
        serverTime: DateUtil.formatIso(new Date())
      },
      error: {
        code: code || 'INTERNAL_ERROR',
        message: message || 'Terjadi kesalahan pada server.',
        details: details || null
      }
    };
  }

  function createAppError(code, message, details) {
    var err = new Error(message);
    err.appCode = code;
    err.details = details || null;
    return err;
  }

  function paginate(items, page, pageSize) {
    var p = Math.max(1, Number(page || 1));
    var ps = Math.min(100, Math.max(1, Number(pageSize || 10)));
    var totalItems = items.length;
    var totalPages = Math.max(1, Math.ceil(totalItems / ps));
    var safePage = Math.min(p, totalPages);
    var start = (safePage - 1) * ps;
    return {
      items: items.slice(start, start + ps),
      pagination: {
        page: safePage,
        pageSize: ps,
        totalItems: totalItems,
        totalPages: totalPages
      }
    };
  }

  return {
    ok: ok,
    error: error,
    createAppError: createAppError,
    paginate: paginate
  };
})();
