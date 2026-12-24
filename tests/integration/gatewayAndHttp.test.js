const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { createGasContext } = require('../mocks/gasRuntime');
const { createGatewayHandler } = require('../../gateway/index.js');

function createMockRes() {
  const headers = {};
  let statusCode = 200;
  let body = null;
  return {
    set: (k, v) => { headers[k.toLowerCase()] = v; },
    status: (code) => { statusCode = code; return resObj; },
    json: (obj) => { body = obj; return resObj; },
    send: (txt) => { body = txt; return resObj; },
    _get: () => ({ statusCode, headers, body })
  };
  var resObj;
}

function makeRes() {
  const headers = {};
  const state = { statusCode: 200, body: null };
  const res = {
    set(k, v) { headers[k.toLowerCase()] = v; },
    status(c) { state.statusCode = c; return res; },
    json(obj) { state.body = obj; return res; },
    send(txt) { state.body = txt; return res; },
    _read() { return { statusCode: state.statusCode, headers, body: state.body }; }
  };
  return res;
}

describe('Hybrid Architecture: GAS doPost/ContentService, Cloud Function Gateway & Static Frontend', () => {
  it('GAS doGet mengembalikan healthcheck JSON dan doPost menangani JSON valid & invalid', () => {
    const gas = createGasContext();
    gas.setupDatabaseAndSeed();

    const getOut = gas.doGet();
    assert.equal(getOut.getMimeType(), 'JSON');
    const getJson = JSON.parse(getOut.getContent());
    assert.equal(getJson.status, 'healthy');

    const badPost = gas.doPost({ postData: { contents: '{invalid-json' } });
    const badJson = JSON.parse(badPost.getContent());
    assert.equal(badJson.success, false);
    assert.equal(badJson.error.code, 'VALIDATION_ERROR');

    const loginPost = gas.doPost({
      postData: {
        contents: JSON.stringify({
          action: 'auth.login',
          payload: { username: 'admin@perusahaan.co.id', password: 'AdminTestPassword123!' }
        })
      }
    });
    const loginJson = JSON.parse(loginPost.getContent());
    assert.equal(loginJson.success, true);
    assert.equal(loginJson.data.session.roleCode, 'ADMIN');
  });

  it('Mode 2 Gateway: memblokir akses langsung ke GAS tanpa GATEWAY_SECRET, memverifikasi CORS & Firebase ID Token', async () => {
    const gas = createGasContext({
      scriptProps: {
        REQUIRE_GATEWAY_SECRET: 'true',
        GATEWAY_SECRET: 'super_secret_gw_key_12345'
      }
    });
    gas.setupDatabaseAndSeed();

    // 1. Akses langsung ke GAS doPost tanpa gatewaySecret -> DITOLAK FORBIDDEN
    const directDenied = JSON.parse(gas.doPost({
      postData: { contents: JSON.stringify({ action: 'auth.login', payload: { username: 'admin@perusahaan.co.id', password: 'AdminTestPassword123!' } }) }
    }).getContent());
    assert.equal(directDenied.success, false);
    assert.equal(directDenied.error.code, 'FORBIDDEN');

    // 2. Bangun handler gateway yang terhubung ke GAS doPost mock
    const handler = createGatewayHandler({
      getEnv: (k, fb) => ({
        ALLOWED_ORIGINS: 'https://absensi.namadomain.com',
        GAS_WEBAPP_URL: 'https://script.google.com/macros/s/mock/exec',
        GATEWAY_SECRET: 'super_secret_gw_key_12345'
      }[k] ?? fb),
      verifyFirebaseIdToken: async (idToken) => {
        if (idToken === 'valid-firebase-jwt') {
          return { uid: 'fb-uid-001', email: 'admin@perusahaan.co.id', email_verified: true };
        }
        throw new Error('Invalid token');
      },
      fetchImpl: async (_url, init) => {
        const out = gas.doPost({ postData: { contents: init.body } });
        return { text: async () => out.getContent() };
      }
    });

    // 3. CORS origin tidak dikenal -> 403 CORS_FORBIDDEN
    const badOriginRes = makeRes();
    await handler({ method: 'POST', headers: { origin: 'https://evil.example.com' }, body: {} }, badOriginRes);
    assert.equal(badOriginRes._read().statusCode, 403);
    assert.equal(badOriginRes._read().body.error.code, 'CORS_FORBIDDEN');

    // 4. OPTIONS preflight pada origin sah -> 204
    const optRes = makeRes();
    await handler({ method: 'OPTIONS', headers: { origin: 'https://absensi.namadomain.com' } }, optRes);
    assert.equal(optRes._read().statusCode, 204);
    assert.equal(optRes._read().headers['access-control-allow-origin'], 'https://absensi.namadomain.com');

    // 5. auth.firebaseLogin dengan token tidak valid -> 401 UNAUTHORIZED
    const badAuthRes = makeRes();
    await handler({
      method: 'POST',
      headers: { origin: 'https://absensi.namadomain.com', authorization: 'Bearer invalid-jwt' },
      body: { action: 'auth.firebaseLogin', payload: {} }
    }, badAuthRes);
    assert.equal(badAuthRes._read().statusCode, 401);

    // 6. auth.firebaseLogin dengan Firebase ID Token sah -> dipetakan ke Admin di Sheets
    const okFbRes = makeRes();
    await handler({
      method: 'POST',
      headers: { origin: 'https://absensi.namadomain.com', authorization: 'Bearer valid-firebase-jwt' },
      body: { action: 'auth.firebaseLogin', payload: { role: 'SPOOFED' } }
    }, okFbRes);
    assert.equal(okFbRes._read().statusCode, 200);
    assert.equal(okFbRes._read().body.success, true);
    assert.equal(okFbRes._read().body.data.session.roleCode, 'ADMIN');
    assert.equal(okFbRes._read().body.data.session.firebaseUid, 'fb-uid-001');
  });

  it('Frontend statis (frontend/public/) bebas GAS scriptlet, bebas Mock, dan seluruh aset valid', () => {
    const publicDir = path.resolve(__dirname, '..', '..', 'frontend', 'public');
    const html = fs.readFileSync(path.join(publicDir, 'index.html'), 'utf8');

    assert.equal(/<\?!=/.test(html), false, 'index.html tidak boleh mengandung scriptlet GAS');
    assert.equal(/google\.script\.run/.test(html), false, 'index.html tidak boleh mengandung google.script.run');
    assert.equal(/prefers-color-scheme:\s*dark/i.test(html), false);

    // Verifikasi seluruh local CSS & JS yang direferensikan di index.html ada dan JS valid
    const links = [...html.matchAll(/href="(\/styles\/[^"]+)"/g)].map(m => m[1]);
    assert.equal(links.length, 3);
    links.forEach(rel => assert.ok(fs.existsSync(path.join(publicDir, rel)), `Missing CSS: ${rel}`));

    const srcs = [...html.matchAll(/src="(\/(?:config|scripts)\/[^"]+)"/g)].map(m => m[1]);
    assert.equal(srcs.length, 13);
    srcs.forEach(rel => {
      const full = path.join(publicDir, rel);
      assert.ok(fs.existsSync(full), `Missing JS: ${rel}`);
      const code = fs.readFileSync(full, 'utf8');
      assert.equal(/google\.script\.run/.test(code), false, `${rel} tidak boleh memanggil google.script.run`);
      assert.equal(/MockApiEngine/i.test(code), false, `${rel} tidak boleh mengandung MockApiEngine`);
      new vm.Script(code, { filename: rel });
    });
  });
});
