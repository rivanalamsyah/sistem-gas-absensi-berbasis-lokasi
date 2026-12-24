const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { createGasContext } = require('../mocks/gasRuntime');

describe('Backend Core Utilities (GAS Runtime Mock)', () => {
  const ctx = createGasContext();

  it('UuidUtil menghasilkan UUID v4 valid dan menolak input tidak valid', () => {
    const id = ctx.UuidUtil.generate();
    assert.equal(ctx.UuidUtil.isValid(id), true);
    assert.equal(ctx.UuidUtil.isValid('not-a-uuid'), false);
    assert.equal(ctx.UuidUtil.isValid('12345'), false);
  });

  it('GeoUtil menghitung jarak Haversine dengan akurat dan memvalidasi koordinat', () => {
    assert.equal(ctx.GeoUtil.isValidCoordinate(-6.2246, 106.8097), true);
    assert.equal(ctx.GeoUtil.isValidCoordinate(95, 106.8), false);
    // Jarak titik yang sama = 0m
    assert.equal(ctx.GeoUtil.calculateDistanceMeters(-6.2246, 106.8097, -6.2246, 106.8097), 0);
    // Pergeseran ~0.001 derajat lintang ~ 111 meter
    const dist = ctx.GeoUtil.calculateDistanceMeters(-6.2246, 106.8097, -6.2256, 106.8097);
    assert.ok(dist >= 100 && dist <= 125, `Jarak diharapkan ~111m, aktual ${dist}m`);
  });

  it('CryptoUtil melakukan hashing salted password & verifikasi HMAC session token secara aman', () => {
    const salt = ctx.CryptoUtil.generateSalt();
    const hash = ctx.CryptoUtil.hashPassword('RahasiaKuat123!', salt);
    assert.equal(ctx.CryptoUtil.verifyPassword('RahasiaKuat123!', salt, hash), true);
    assert.equal(ctx.CryptoUtil.verifyPassword('SalahPassword', salt, hash), false);

    const sessionId = ctx.UuidUtil.generate();
    const token = ctx.CryptoUtil.signSessionId(sessionId);
    assert.equal(ctx.CryptoUtil.verifySessionToken(token), sessionId);
    assert.equal(ctx.CryptoUtil.verifySessionToken(token + 'tampered'), null);
  });

  it('ResponseUtil membentuk envelope standar & pagination', () => {
    const paged = ctx.ResponseUtil.paginate([1, 2, 3, 4, 5], 2, 2);
    assert.deepEqual(paged.items, [3, 4]);
    assert.equal(paged.pagination.totalPages, 3);
  });
});
