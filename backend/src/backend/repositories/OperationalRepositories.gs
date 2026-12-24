/**
 * LeaveRequestRepository, HolidayRepository, AttendanceCorrectionRepository, AuditLogRepository, SettingRepository
 */
var LeaveRequestRepository = (function () {
  var repo = BaseRepository.create(SheetSchema.SHEETS.LEAVE_REQUESTS);
  function findByEmployee(employeeId) {
    return repo.findWhere(function (l) { return l.employee_id === employeeId; });
  }
  return Object.assign({}, repo, { findByEmployee: findByEmployee });
})();

var HolidayRepository = (function () {
  var repo = BaseRepository.create(SheetSchema.SHEETS.HOLIDAYS);
  function findByDateAndOffice(ymd, officeId) {
    return repo.findOne(function (h) {
      var allOff = h.applies_to_all_offices === true || h.applies_to_all_offices === 'TRUE' || h.applies_to_all_offices === 'true';
      return h.holiday_date === ymd && (allOff || h.office_id === officeId);
    });
  }
  return Object.assign({}, repo, { findByDateAndOffice: findByDateAndOffice });
})();

var AttendanceCorrectionRepository = (function () {
  var repo = BaseRepository.create(SheetSchema.SHEETS.ATTENDANCE_CORRECTIONS);
  function findByEmployee(employeeId) {
    return repo.findWhere(function (c) { return c.employee_id === employeeId; });
  }
  return Object.assign({}, repo, { findByEmployee: findByEmployee });
})();

var AuditLogRepository = (function () {
  var repo = BaseRepository.create(SheetSchema.SHEETS.AUDIT_LOGS);
  return Object.assign({}, repo);
})();

var SettingRepository = (function () {
  var repo = BaseRepository.create(SheetSchema.SHEETS.SETTINGS);
  function findByKey(key) {
    return repo.findOne(function (s) { return s.key === key; });
  }
  function getValue(key, fallback) {
    var row = findByKey(key);
    if (!row) return fallback;
    if (row.value_type === 'NUMBER') return Number(row.value);
    if (row.value_type === 'BOOLEAN') return row.value === true || row.value === 'TRUE' || row.value === 'true';
    if (row.value_type === 'JSON') {
      try { return JSON.parse(row.value); } catch (_) { return fallback; }
    }
    return row.value;
  }
  return Object.assign({}, repo, { findByKey: findByKey, getValue: getValue });
})();
