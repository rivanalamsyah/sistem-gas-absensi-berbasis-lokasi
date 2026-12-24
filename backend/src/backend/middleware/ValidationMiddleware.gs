/**
 * ValidationMiddleware — Validasi Dasar Payload & Pencegahan Input Berbahaya
 */
var ValidationMiddleware = (function () {
  function validate(action, payload) {
    if (payload !== undefined && payload !== null && typeof payload !== 'object') {
      throw ResponseUtil.createAppError('VALIDATION_ERROR', 'Format payload tidak valid.');
    }
    var p = payload || {};
    var uuidFields = ['officeId', 'departmentId', 'defaultOfficeId', 'defaultShiftId', 'shiftId', 'leaveId', 'correctionId', 'userId', 'employeeId', 'attendanceId', 'requestedOfficeId'];
    for (var i = 0; i < uuidFields.length; i++) {
      var key = uuidFields[i];
      if (p[key] && !UuidUtil.isValid(String(p[key]))) {
        throw ResponseUtil.createAppError('VALIDATION_ERROR', 'Format identifier "' + key + '" tidak valid (harus UUID v4).');
      }
    }
    if (p.reason && String(p.reason).length > 500) {
      throw ResponseUtil.createAppError('VALIDATION_ERROR', 'Alasan maksimal 500 karakter.');
    }
    if (p.notes && String(p.notes).length > 500) {
      throw ResponseUtil.createAppError('VALIDATION_ERROR', 'Catatan maksimal 500 karakter.');
    }
  }

  return { validate: validate };
})();
