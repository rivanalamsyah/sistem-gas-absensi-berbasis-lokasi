/**
 * AttendanceRepository — Transaksi Harian Kehadiran
 */
var AttendanceRepository = (function () {
  var repo = BaseRepository.create(SheetSchema.SHEETS.ATTENDANCE);

  function findByEmployeeAndDate(employeeId, ymd) {
    return repo.findOne(function (a) {
      return a.employee_id === employeeId && a.attendance_date === ymd;
    });
  }

  function findOpenCheckIn(employeeId, todayYmd, yesterdayYmd) {
    var all = repo.findWhere(function (a) {
      return a.employee_id === employeeId && Boolean(a.checkin_time) && !a.checkout_time;
    });
    for (var i = 0; i < all.length; i++) {
      if (all[i].attendance_date === todayYmd || all[i].attendance_date === yesterdayYmd) {
        return all[i];
      }
    }
    return null;
  }

  function findByEmployee(employeeId) {
    return repo.findWhere(function (a) { return a.employee_id === employeeId; });
  }

  function findByDate(ymd) {
    return repo.findWhere(function (a) { return a.attendance_date === ymd; });
  }

  return Object.assign({}, repo, {
    findByEmployeeAndDate: findByEmployeeAndDate,
    findOpenCheckIn: findOpenCheckIn,
    findByEmployee: findByEmployee,
    findByDate: findByDate
  });
})();
