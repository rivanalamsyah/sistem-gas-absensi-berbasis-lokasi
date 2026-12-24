/**
 * GeoService — Validasi Koordinat GPS, Perhitungan Haversine & Deteksi Anomali
 */
var GeoService = (function () {
  function validateGeofence(ctx, params) {
    var lat = Number(params.latitude);
    var lng = Number(params.longitude);
    var accuracyM = Number(params.accuracyMeters);
    var office = params.office;

    if (!office) {
      throw ResponseUtil.createAppError('NOT_FOUND', 'Kantor referensi tidak ditemukan.');
    }
    var isActive = office.is_active === true || office.is_active === 'TRUE' || office.is_active === 'true';
    if (!isActive) {
      throw ResponseUtil.createAppError('CONFLICT', 'Kantor "' + office.name + '" saat ini berstatus nonaktif.');
    }

    if (!GeoUtil.isValidCoordinate(lat, lng)) {
      throw ResponseUtil.createAppError('VALIDATION_ERROR', 'Koordinat GPS tidak valid.');
    }
    if (isNaN(accuracyM) || accuracyM < 0) {
      throw ResponseUtil.createAppError('VALIDATION_ERROR', 'Nilai akurasi GPS tidak valid.');
    }

    var maxAcc = SettingRepository.getValue('MAX_GPS_ACCURACY_METERS', AppConfig.DEFAULTS.MAX_GPS_ACCURACY_METERS);
    if (accuracyM > maxAcc) {
      AuditService.record(ctx, {
        action: 'GPS_LOW_ACCURACY_REJECTED', entityType: 'Offices', entityId: office.id,
        after: { accuracyMeters: accuracyM, maxAllowed: maxAcc }, status: 'FAILURE'
      });
      throw ResponseUtil.createAppError('GPS_LOW_ACCURACY', 'Akurasi GPS (±' + Math.round(accuracyM) + 'm) melebihi batas maksimal ' + maxAcc + 'm. Pindah ke area terbuka.');
    }

    var officeLat = Number(office.latitude);
    var officeLng = Number(office.longitude);
    var allowedRadius = Number(office.radius_meters);
    var distanceM = GeoUtil.calculateDistanceMeters(lat, lng, officeLat, officeLng);

    if (distanceM > allowedRadius) {
      AuditService.record(ctx, {
        action: 'GEOFENCE_REJECTED', entityType: 'Offices', entityId: office.id,
        after: { distanceMeters: distanceM, allowedRadiusMeters: allowedRadius, lat: lat, lng: lng }, status: 'FAILURE'
      });
      throw ResponseUtil.createAppError(
        'OUTSIDE_GEOFENCE',
        'Lokasi Anda berjarak ' + distanceM + ' meter dari ' + office.name + ' (maksimal ' + allowedRadius + ' meter).',
        { distanceMeters: distanceM, allowedRadiusMeters: allowedRadius }
      );
    }

    // Pencatatan anomali non-blokir untuk pemeriksaan Admin lebih lanjut
    var anomalies = [];
    if (accuracyM === 0) {
      anomalies.push('EXACT_ZERO_ACCURACY');
    }
    if (params.clientTimestamp) {
      var clientDt = new Date(params.clientTimestamp);
      if (!isNaN(clientDt.getTime())) {
        var driftMin = Math.abs(DateUtil.diffMinutes(new Date(), clientDt));
        if (driftMin > AppConfig.DEFAULTS.CLOCK_DRIFT_ANOMALY_MINUTES) {
          anomalies.push('CLIENT_CLOCK_DRIFT_' + driftMin + 'M');
        }
      }
    }

    return {
      latitude: lat,
      longitude: lng,
      accuracyMeters: Math.round(accuracyM),
      distanceMeters: distanceM,
      allowedRadiusMeters: allowedRadius,
      anomalies: anomalies
    };
  }

  return { validateGeofence: validateGeofence };
})();
