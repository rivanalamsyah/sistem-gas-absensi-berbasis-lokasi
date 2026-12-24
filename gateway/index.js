/**
 * Firebase Cloud Function API Gateway (`apiGateway`)
 * - Menyembunyikan URL Web App Google Apps Script dari browser publik.
 * - Mengunci CORS khusus ke domain custom yang diizinkan (`ALLOWED_ORIGINS`).
 * - Memverifikasi Firebase Authentication ID Token secara kriptografis (jika dikirim via Bearer).
 * - Menyuntikkan `GATEWAY_SECRET` server-to-server sebelum meneruskan ke GAS `doPost(e)`.
 */

function createGatewayHandler(deps) {
  const getEnv = deps.getEnv || ((k, fb) => process.env[k] || fb);
  const fetchImpl = deps.fetchImpl || globalThis.fetch;
  const verifyFirebaseIdToken = deps.verifyFirebaseIdToken;

  return async function handleGatewayRequest(req, res) {
    const allowedOriginsRaw = getEnv('ALLOWED_ORIGINS', '');
    const allowedOrigins = allowedOriginsRaw
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);
    const reqOrigin = req.headers && req.headers.origin;

    if (reqOrigin && allowedOrigins.length > 0) {
      if (!allowedOrigins.includes(reqOrigin)) {
        res.status(403).json({
          success: false,
          data: null,
          error: { code: 'CORS_FORBIDDEN', message: 'Origin tidak diizinkan mengakses gateway ini.' }
        });
        return;
      }
      res.set('Access-Control-Allow-Origin', reqOrigin);
      res.set('Vary', 'Origin');
    }

    res.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    if (req.method === 'OPTIONS') {
      res.status(204).send('');
      return;
    }

    if (req.method !== 'POST') {
      res.status(405).json({
        success: false,
        data: null,
        error: { code: 'METHOD_NOT_ALLOWED', message: 'Hanya metode POST yang didukung.' }
      });
      return;
    }

    const gasUrl = getEnv('GAS_WEBAPP_URL', '');
    const gatewaySecret = getEnv('GATEWAY_SECRET', '');
    if (!gasUrl || !gatewaySecret) {
      res.status(500).json({
        success: false,
        data: null,
        error: { code: 'GATEWAY_MISCONFIGURED', message: 'Konfigurasi GAS_WEBAPP_URL atau GATEWAY_SECRET belum diatur.' }
      });
      return;
    }

    let body = req.body;
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch (_) {
        res.status(400).json({
          success: false,
          data: null,
          error: { code: 'VALIDATION_ERROR', message: 'Body JSON tidak valid.' }
        });
        return;
      }
    }
    body = body && typeof body === 'object' ? body : {};

    // Verifikasi kriptografis Firebase ID Token jika header Authorization dikirim atau action === 'auth.firebaseLogin'
    let verifiedFirebaseIdentity = null;
    const authHeader = (req.headers && (req.headers.authorization || req.headers.Authorization)) || '';
    const bearerMatch = String(authHeader).match(/^Bearer\s+(.+)$/i);

    if (bearerMatch || body.action === 'auth.firebaseLogin') {
      if (!bearerMatch || !verifyFirebaseIdToken) {
        res.status(401).json({
          success: false,
          data: null,
          error: { code: 'UNAUTHORIZED', message: 'Firebase ID Token wajib disertakan untuk autentikasi Firebase.' }
        });
        return;
      }
      try {
        const decoded = await verifyFirebaseIdToken(bearerMatch[1]);
        verifiedFirebaseIdentity = {
          uid: decoded.uid,
          email: decoded.email || '',
          emailVerified: Boolean(decoded.email_verified)
        };
      } catch (_) {
        res.status(401).json({
          success: false,
          data: null,
          error: { code: 'UNAUTHORIZED', message: 'Firebase ID Token tidak valid atau kedaluwarsa.' }
        });
        return;
      }
    }

    const forwardPayload = {
      action: body.action,
      token: body.token || null,
      payload: body.payload || {},
      clientMeta: body.clientMeta || null,
      gatewaySecret,
      verifiedFirebaseIdentity
    };

    try {
      const gasRes = await fetchImpl(gasUrl, {
        method: 'POST',
        redirect: 'follow',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(forwardPayload)
      });
      const text = await gasRes.text();
      let jsonOut;
      try {
        jsonOut = JSON.parse(text);
      } catch (_) {
        res.status(502).json({
          success: false,
          data: null,
          error: { code: 'BAD_GATEWAY', message: 'Respons backend Google Apps Script tidak valid.' }
        });
        return;
      }
      res.status(200).json(jsonOut);
    } catch (_) {
      res.status(502).json({
        success: false,
        data: null,
        error: { code: 'GATEWAY_TIMEOUT', message: 'Gagal menghubungi backend Google Apps Script.' }
      });
    }
  };
}

// Export untuk Firebase Cloud Functions runtime (saat package firebase-functions tersedia)
let apiGateway = null;
try {
  const { onRequest } = require('firebase-functions/v2/https');
  const admin = require('firebase-admin');
  if (!admin.apps.length) admin.initializeApp();
  const handler = createGatewayHandler({
    verifyFirebaseIdToken: (idToken) => admin.auth().verifyIdToken(idToken, true)
  });
  apiGateway = onRequest({
    region: 'asia-southeast2',
    timeoutSeconds: 60,
    secrets: ['GAS_WEBAPP_URL', 'GATEWAY_SECRET']
  }, handler);
} catch (_) {
  // Saat pengujian unit lokal tanpa node_modules gateway, gunakan createGatewayHandler langsung
}

module.exports = {
  createGatewayHandler,
  apiGateway
};
