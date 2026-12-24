/**
 * Konfigurasi Aplikasi & Akses Aman ke ScriptProperties
 * Tidak menyimpan rahasia secara hardcoded di source code.
 */
var AppConfig = (function () {
  var DEFAULTS = {
    TIMEZONE: 'Asia/Jakarta',
    MAX_GPS_ACCURACY_METERS: 100,
    MAX_SELFIE_BYTES: 550 * 1024,
    MAX_ATTACHMENT_BYTES: 2 * 1024 * 1024,
    SESSION_TTL_SECONDS: 21600, // Maksimal GAS CacheService 6 jam
    MAX_FAILED_LOGIN_ATTEMPTS: 5,
    ACCOUNT_LOCK_MINUTES: 15,
    RATE_LIMIT_LOGIN_MAX: 10,
    RATE_LIMIT_LOGIN_WINDOW_SEC: 900,
    RATE_LIMIT_API_MAX: 90,
    RATE_LIMIT_API_WINDOW_SEC: 60,
    MAX_CORRECTION_LOOKBACK_DAYS: 7,
    CLOCK_DRIFT_ANOMALY_MINUTES: 15,
    CACHE_TTL_MASTER_SEC: 3600
  };

  function getScriptProps_() {
    return PropertiesService.getScriptProperties();
  }

  function getRequiredProp(key) {
    var val = getScriptProps_().getProperty(key);
    if (!val) {
      throw new Error('Konfigurasi ScriptProperties "' + key + '" belum diatur.');
    }
    return val;
  }

  function getOptionalProp(key, fallback) {
    var val = getScriptProps_().getProperty(key);
    return val !== null && val !== undefined && val !== '' ? val : fallback;
  }

  function getSpreadsheetId() {
    return getRequiredProp('SPREADSHEET_ID');
  }

  function getDriveRootFolderId() {
    return getRequiredProp('DRIVE_ROOT_FOLDER_ID');
  }

  function getHmacSecret() {
    return getRequiredProp('HMAC_SECRET');
  }

  function getPasswordPepper() {
    return getRequiredProp('PASSWORD_PEPPER');
  }

  function getEnvMode() {
    return getOptionalProp('ENV_MODE', 'production');
  }

  function isGatewaySecretRequired() {
    return getOptionalProp('REQUIRE_GATEWAY_SECRET', 'false') === 'true';
  }

  function getGatewaySecret() {
    return getRequiredProp('GATEWAY_SECRET');
  }

  return {
    DEFAULTS: DEFAULTS,
    getRequiredProp: getRequiredProp,
    getOptionalProp: getOptionalProp,
    getSpreadsheetId: getSpreadsheetId,
    getDriveRootFolderId: getDriveRootFolderId,
    getHmacSecret: getHmacSecret,
    getPasswordPepper: getPasswordPepper,
    getEnvMode: getEnvMode,
    isGatewaySecretRequired: isGatewaySecretRequired,
    getGatewaySecret: getGatewaySecret
  };
})();
