/**
 * EmployeeRepository — Pengelolaan Master Karyawan (Employees)
 */
var EmployeeRepository = (function () {
  var repo = BaseRepository.create(SheetSchema.SHEETS.EMPLOYEES);

  function findByCode(code) {
    if (!code) return null;
    var norm = String(code).trim().toUpperCase();
    return repo.findOne(function (e) {
      return String(e.employee_code || '').trim().toUpperCase() === norm;
    });
  }

  function findByEmail(email) {
    if (!email) return null;
    var norm = String(email).trim().toLowerCase();
    return repo.findOne(function (e) {
      return String(e.email || '').trim().toLowerCase() === norm;
    });
  }

  return Object.assign({}, repo, {
    findByCode: findByCode,
    findByEmail: findByEmail
  });
})();
