/**
 * DepartmentRepository — Pengelolaan Master Departemen
 */
var DepartmentRepository = (function () {
  var repo = BaseRepository.create(SheetSchema.SHEETS.DEPARTMENTS);

  function findByCode(code) {
    var norm = String(code || '').trim().toUpperCase();
    return repo.findOne(function (d) { return String(d.code || '').toUpperCase() === norm; });
  }

  return Object.assign({}, repo, { findByCode: findByCode });
})();
