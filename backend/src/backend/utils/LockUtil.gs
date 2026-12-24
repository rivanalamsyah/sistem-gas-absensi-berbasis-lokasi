/**
 * Wrapper LockService untuk Transaksi Konkuren yang Aman
 */
var LockUtil = (function () {
  function withScriptLock(fn, timeoutMs) {
    var waitMs = timeoutMs || 10000;
    var lock = LockService.getScriptLock();
    var acquired = false;
    try {
      acquired = lock.tryLock(waitMs);
      if (!acquired) {
        var err = new Error('Sistem sedang sibuk melayani transaksi lain. Silakan coba beberapa saat lagi.');
        err.code = 'LOCK_TIMEOUT';
        throw err;
      }
      return fn();
    } finally {
      if (acquired) {
        try {
          lock.releaseLock();
        } catch (_) {}
      }
    }
  }

  return { withScriptLock: withScriptLock };
})();
