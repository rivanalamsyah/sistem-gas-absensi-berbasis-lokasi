/**
 * Utilitas Tanggal & Waktu Server Otoritatif (Asia/Jakarta)
 */
var DateUtil = (function () {
  function getTz_(tz) {
    return tz || AppConfig.DEFAULTS.TIMEZONE;
  }

  function now() {
    return new Date();
  }

  function formatIso(dateObj, tz) {
    var d = dateObj || new Date();
    return Utilities.formatDate(d, getTz_(tz), "yyyy-MM-dd'T'HH:mm:ssXXX");
  }

  function formatYmd(dateObj, tz) {
    var d = dateObj || new Date();
    return Utilities.formatDate(d, getTz_(tz), 'yyyy-MM-dd');
  }

  function formatHm(dateObj, tz) {
    var d = dateObj || new Date();
    return Utilities.formatDate(d, getTz_(tz), 'HH:mm');
  }

  function addDaysYmd(ymd, deltaDays) {
    var parts = String(ymd).split('-').map(Number);
    var dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    dt.setUTCDate(dt.getUTCDate() + deltaDays);
    return dt.toISOString().slice(0, 10);
  }

  function diffDaysInclusive(startYmd, endYmd) {
    var s = new Date(startYmd + 'T00:00:00Z');
    var e = new Date(endYmd + 'T00:00:00Z');
    return Math.floor((e.getTime() - s.getTime()) / 86400000) + 1;
  }

  function getDayOfWeek(ymd) {
    var d = new Date(ymd + 'T12:00:00Z');
    return d.getUTCDay(); // 0=Min .. 6=Sab
  }

  /**
   * Membangun objek Date untuk tanggal kerja (YYYY-MM-DD) dan jam (HH:mm) pada timezone kantor
   */
  function parseLocalDateTime(ymd, hhmm, tzOffset) {
    var off = tzOffset || '+07:00';
    return new Date(ymd + 'T' + hhmm + ':00' + off);
  }

  function diffMinutes(laterDate, earlierDate) {
    return Math.floor((laterDate.getTime() - earlierDate.getTime()) / 60000);
  }

  return {
    now: now,
    formatIso: formatIso,
    formatYmd: formatYmd,
    formatHm: formatHm,
    addDaysYmd: addDaysYmd,
    diffDaysInclusive: diffDaysInclusive,
    getDayOfWeek: getDayOfWeek,
    parseLocalDateTime: parseLocalDateTime,
    diffMinutes: diffMinutes
  };
})();
