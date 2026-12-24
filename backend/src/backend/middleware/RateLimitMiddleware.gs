/**
 * RateLimitMiddleware — Perlindungan Brute-Force Login & Lonjakan Request API
 */
var RateLimitMiddleware = (function () {
  function checkAndIncrement_(bucketKey, maxAttempts, windowSeconds) {
    var cache = CacheService.getScriptCache();
    var current = Number(cache.get(bucketKey) || 0);
    if (current >= maxAttempts) {
      return false;
    }
    cache.put(bucketKey, String(current + 1), windowSeconds);
    return true;
  }

  function enforce(ctx, action, payload, token) {
    if (action === 'auth.login') {
      var uname = String((payload && payload.username) || 'unknown').trim().toLowerCase();
      var loginKey = 'rl_login_' + CryptoUtil.sha256Hex(uname).substring(0, 24);
      var ok = checkAndIncrement_(loginKey, AppConfig.DEFAULTS.RATE_LIMIT_LOGIN_MAX, AppConfig.DEFAULTS.RATE_LIMIT_LOGIN_WINDOW_SEC);
      if (!ok) {
        throw ResponseUtil.createAppError('RATE_LIMITED', 'Terlalu banyak percobaan login. Silakan coba kembali dalam beberapa menit.');
      }
      return;
    }

    if (token) {
      var apiKey = 'rl_api_' + CryptoUtil.sha256Hex(token).substring(0, 24);
      var apiOk = checkAndIncrement_(apiKey, AppConfig.DEFAULTS.RATE_LIMIT_API_MAX, AppConfig.DEFAULTS.RATE_LIMIT_API_WINDOW_SEC);
      if (!apiOk) {
        throw ResponseUtil.createAppError('RATE_LIMITED', 'Batas permintaan API tercapai. Mohon tunggu sebentar.');
      }
    }
  }

  return { enforce: enforce };
})();
