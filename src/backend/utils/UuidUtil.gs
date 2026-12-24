/**
 * Utilitas Generator & Validator UUID v4
 */
var UuidUtil = (function () {
  var UUID_V4_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  function generate() {
    if (typeof Utilities !== 'undefined' && Utilities.getUuid) {
      var raw = Utilities.getUuid().toLowerCase();
      // Pastikan bit versi 4 & variant RFC 4122 tanpa menimpa tanda hubung indeks 18
      return raw.slice(0, 14) + '4' + raw.slice(15, 19) + '8' + raw.slice(20);
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      var r = (Math.random() * 16) | 0;
      var v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  function isValid(val) {
    return typeof val === 'string' && UUID_V4_REGEX.test(val.trim());
  }

  return {
    generate: generate,
    isValid: isValid
  };
})();
