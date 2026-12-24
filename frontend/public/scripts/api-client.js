/**
 * API Client Terpadu (Firebase Hosting -> API Gateway / Google Apps Script doPost)
 * Mendukung dua mode transport terkonfigurasi di `window.__APP_CONFIG__`:
 * 1. GATEWAY: POST JSON ke `/api/dispatch` pada custom domain (menyembunyikan URL GAS sepenuhnya).
 * 2. GAS_DIRECT: CORS Simple Request (`Content-Type: text/plain;charset=utf-8`, `redirect: 'follow'`)
 *    langsung ke URL GAS Web App `doPost(e)` tanpa memicu preflight OPTIONS.
 */
window.ApiClient = (function () {
  let firebaseTokenProvider = null;

  function setFirebaseTokenProvider(fn) {
    firebaseTokenProvider = typeof fn === 'function' ? fn : null;
  }

  function generateIdempotencyKey() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID();
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      var r = (Math.random() * 16) | 0;
      var v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  async function call(action, payload) {
    const cfg = window.__APP_CONFIG__ || {
      transportMode: 'GATEWAY',
      apiEndpoint: '/api/dispatch',
      requestTimeoutMs: 25000
    };

    if (!cfg.apiEndpoint) {
      return {
        success: false,
        data: null,
        meta: { correlationId: null, serverTime: new Date().toISOString() },
        error: {
          code: 'CONFIG_ERROR',
          message: 'Endpoint API belum dikonfigurasi pada frontend/public/config/env.js.'
        }
      };
    }

    const token = AppState.state.token;
    const isGateway = cfg.transportMode === 'GATEWAY';
    const headers = {
      'Content-Type': isGateway ? 'application/json' : 'text/plain;charset=utf-8'
    };

    if (isGateway && firebaseTokenProvider) {
      try {
        const fbToken = await firebaseTokenProvider();
        if (fbToken) headers['Authorization'] = `Bearer ${fbToken}`;
      } catch (_) {}
    }

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller
      ? setTimeout(() => controller.abort(), Number(cfg.requestTimeoutMs || 25000))
      : null;

    try {
      const response = await fetch(cfg.apiEndpoint, {
        method: 'POST',
        mode: 'cors',
        redirect: 'follow',
        headers,
        signal: controller ? controller.signal : undefined,
        body: JSON.stringify({
          action,
          token,
          payload: payload || {},
          clientMeta: {
            platform: navigator.platform || 'Web',
            viewport: `${window.innerWidth}x${window.innerHeight}`,
            origin: window.location.origin
          }
        })
      });

      const rawText = await response.text();
      let parsed;
      try {
        parsed = JSON.parse(rawText);
      } catch (_) {
        return {
          success: false,
          data: null,
          meta: { correlationId: null, serverTime: new Date().toISOString() },
          error: {
            code: 'INVALID_BACKEND_RESPONSE',
            message: response.status >= 500
              ? 'Server backend sedang mengalami gangguan. Silakan coba sesaat lagi.'
              : 'Respons backend bukan JSON valid. Periksa deployment Web App GAS (pastikan akses Web App & CORS sesuai).'
          }
        };
      }

      if (parsed && parsed.error && parsed.error.code === 'UNAUTHORIZED' && action !== 'auth.login' && action !== 'auth.firebaseLogin') {
        AppState.clearAuth();
        AppRouter.renderShell();
      }
      return parsed;
    } catch (err) {
      const isTimeout = err && err.name === 'AbortError';
      return {
        success: false,
        data: null,
        meta: { correlationId: null, serverTime: new Date().toISOString() },
        error: {
          code: isTimeout ? 'REQUEST_TIMEOUT' : 'NETWORK_ERROR',
          message: isTimeout
            ? 'Permintaan ke server melebihi batas waktu. Periksa koneksi internet Anda dan coba lagi.'
            : 'Gagal terhubung ke server API. Periksa koneksi internet atau konfigurasi endpoint.'
        }
      };
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
  }

  return {
    call,
    generateIdempotencyKey,
    setFirebaseTokenProvider,
    isMockMode: () => false
  };
})();
