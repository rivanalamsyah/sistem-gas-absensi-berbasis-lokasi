/**
 * Utilitas Kriptografi GAS:
 * - Salted Iterative HMAC-SHA256 Password Hashing
 * - Constant-Time String Comparison
 * - HMAC-SHA256 Session Token Signing & Verification
 */
var CryptoUtil = (function () {
  var HASH_ITERATIONS = 500; // Cepat di V8 GAS (<50ms) dengan pepper + salt unik

  function bytesToHex_(bytes) {
    var out = [];
    for (var i = 0; i < bytes.length; i++) {
      var b = bytes[i];
      if (b < 0) b += 256;
      var hex = b.toString(16);
      out.push(hex.length === 1 ? '0' + hex : hex);
    }
    return out.join('');
  }

  function hmacSha256Hex(message, secret) {
    var sig = Utilities.computeHmacSha256Signature(String(message), String(secret));
    return bytesToHex_(sig);
  }

  function sha256Hex(input) {
    var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(input), Utilities.Charset.UTF_8);
    return bytesToHex_(digest);
  }

  function generateSalt() {
    var seed = Utilities.getUuid() + '|' + Date.now() + '|' + Math.random();
    return sha256Hex(seed).substring(0, 32);
  }

  function hashPassword(plainPassword, salt, pepper) {
    var p = pepper || AppConfig.getPasswordPepper();
    var current = String(plainPassword) + ':' + String(salt) + ':' + String(p);
    for (var i = 0; i < HASH_ITERATIONS; i++) {
      current = hmacSha256Hex(current + ':' + i, p + ':' + salt);
    }
    return current;
  }

  function constantTimeEquals(a, b) {
    var sa = String(a || '');
    var sb = String(b || '');
    var diff = sa.length ^ sb.length;
    var len = Math.max(sa.length, sb.length);
    for (var i = 0; i < len; i++) {
      var ca = i < sa.length ? sa.charCodeAt(i) : 0;
      var cb = i < sb.length ? sb.charCodeAt(i) : 0;
      diff |= ca ^ cb;
    }
    return diff === 0;
  }

  function verifyPassword(plainPassword, salt, expectedHash, pepper) {
    if (!plainPassword || !salt || !expectedHash) return false;
    var computed = hashPassword(plainPassword, salt, pepper);
    return constantTimeEquals(computed, expectedHash);
  }

  function signSessionId(sessionId) {
    var secret = AppConfig.getHmacSecret();
    var sig = hmacSha256Hex(sessionId, secret);
    return sessionId + '.' + sig;
  }

  function verifySessionToken(token) {
    if (!token || typeof token !== 'string') return null;
    var parts = token.split('.');
    if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
    var sessionId = parts[0];
    var providedSig = parts[1];
    var expectedSig = hmacSha256Hex(sessionId, AppConfig.getHmacSecret());
    if (!constantTimeEquals(providedSig, expectedSig)) return null;
    return sessionId;
  }

  return {
    hmacSha256Hex: hmacSha256Hex,
    sha256Hex: sha256Hex,
    generateSalt: generateSalt,
    hashPassword: hashPassword,
    verifyPassword: verifyPassword,
    constantTimeEquals: constantTimeEquals,
    signSessionId: signSessionId,
    verifySessionToken: verifySessionToken
  };
})();
