/**
 * AuthMiddleware — Verifikasi Token Sesi HMAC & Status Aktif Pengguna
 */
var AuthMiddleware = (function () {
  var PUBLIC_ACTIONS = ['auth.login', 'auth.firebaseLogin'];

  function authenticate(ctx, action, token) {
    if (PUBLIC_ACTIONS.indexOf(action) !== -1) {
      return null;
    }
    if (!token) {
      throw ResponseUtil.createAppError('UNAUTHORIZED', 'Token autentikasi diperlukan. Silakan masuk terlebih dahulu.');
    }
    var sessionId = CryptoUtil.verifySessionToken(token);
    if (!sessionId) {
      throw ResponseUtil.createAppError('UNAUTHORIZED', 'Token sesi tidak sah atau telah dimodifikasi.');
    }
    var session = CacheUtil.getJson('sess_' + sessionId);
    if (!session) {
      throw ResponseUtil.createAppError('UNAUTHORIZED', 'Sesi Anda telah berakhir. Silakan masuk kembali.');
    }

    // Periksa apakah seluruh sesi user di-revoke (saat reset sandi / ubah role / kunci akun)
    var revokedBefore = CacheUtil.getJson('revoked_user_' + session.userId);
    if (revokedBefore && session.issuedAtMs && session.issuedAtMs <= revokedBefore.ts) {
      CacheUtil.remove('sess_' + sessionId);
      throw ResponseUtil.createAppError('UNAUTHORIZED', 'Sesi diakhiri karena perubahan keamanan akun. Silakan masuk kembali.');
    }

    ctx.sessionId = sessionId;
    ctx.session = session;
    return session;
  }

  return { authenticate: authenticate };
})();
