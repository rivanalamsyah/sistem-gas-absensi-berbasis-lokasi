/**
 * Utilitas Geospasial Murni (Rumus Haversine & Validasi Koordinat)
 */
var GeoUtil = (function () {
  var EARTH_RADIUS_METERS = 6371000;

  function toRadians_(deg) {
    return (deg * Math.PI) / 180;
  }

  function isValidCoordinate(lat, lng) {
    return (
      typeof lat === 'number' && !isNaN(lat) && isFinite(lat) && lat >= -90 && lat <= 90 &&
      typeof lng === 'number' && !isNaN(lng) && isFinite(lng) && lng >= -180 && lng <= 180
    );
  }

  function calculateDistanceMeters(lat1, lng1, lat2, lng2) {
    var dLat = toRadians_(lat2 - lat1);
    var dLon = toRadians_(lng2 - lng1);
    var a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRadians_(lat1)) * Math.cos(toRadians_(lat2)) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    var c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Math.round(EARTH_RADIUS_METERS * c);
  }

  return {
    isValidCoordinate: isValidCoordinate,
    calculateDistanceMeters: calculateDistanceMeters
  };
})();
