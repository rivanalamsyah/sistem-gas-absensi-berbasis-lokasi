/**
 * Wrapper CacheService untuk Optimalisasi Pembacaan & Invalidasi Master Data
 */
var CacheUtil = (function () {
  var MAX_ENTRY_BYTES = 95000; // Batas aman di bawah 100 KB per key CacheService

  function getCache_() {
    return CacheService.getScriptCache();
  }

  function getJson(key) {
    try {
      var raw = getCache_().get(String(key));
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (_) {
      return null;
    }
  }

  function putJson(key, value, ttlSeconds) {
    try {
      var serialized = JSON.stringify(value);
      if (serialized.length > MAX_ENTRY_BYTES) {
        return false; // Lewati cache jika melebihi batas GAS 100 KB
      }
      var ttl = Math.min(21600, Math.max(10, Number(ttlSeconds || 3600)));
      getCache_().put(String(key), serialized, ttl);
      return true;
    } catch (_) {
      return false;
    }
  }

  function remove(key) {
    try {
      getCache_().remove(String(key));
    } catch (_) {}
  }

  return {
    getJson: getJson,
    putJson: putJson,
    remove: remove
  };
})();
