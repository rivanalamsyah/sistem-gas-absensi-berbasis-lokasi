/**
 * ScheduleRepository — Pengelolaan Jadwal Kerja Karyawan
 */
var ScheduleRepository = (function () {
  var repo = BaseRepository.create(SheetSchema.SHEETS.SCHEDULES);

  function findByEmployeeAndDate(employeeId, workDate) {
    return repo.findOne(function (s) {
      return s.employee_id === employeeId && s.work_date === workDate;
    });
  }

  function findByEmployeeRange(employeeId, startDate, endDate) {
    return repo.findWhere(function (s) {
      return s.employee_id === employeeId && s.work_date >= startDate && s.work_date <= endDate;
    });
  }

  return Object.assign({}, repo, {
    findByEmployeeAndDate: findByEmployeeAndDate,
    findByEmployeeRange: findByEmployeeRange
  });
})();
