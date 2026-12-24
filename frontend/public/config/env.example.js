/**
 * Template Konfigurasi Runtime Frontend (Firebase Hosting)
 * Salin atau hasilkan `env.js` melalui `node frontend/scripts/build-env.js <development|production>`
 *
 * transportMode:
 * - "GATEWAY"    -> Memanggil `/api/dispatch` pada domain custom (via Firebase Hosting Rewrite + Cloud Function).
 *                   URL Google Apps Script tersembunyi sepenuhnya di server.
 * - "GAS_DIRECT" -> Memanggil langsung URL GAS `https://script.google.com/macros/s/<DEPLOY_ID>/exec`
 *                   menggunakan CORS Simple Request (Content-Type: text/plain;charset=utf-8).
 *                   Cocok untuk Firebase Spark Plan (tanpa Cloud Functions), namun URL GAS terlihat di DevTools.
 */
window.__APP_CONFIG__ = {
  environment: 'production',
  transportMode: 'GATEWAY',
  apiEndpoint: '/api/dispatch',
  requestTimeoutMs: 25000
};
