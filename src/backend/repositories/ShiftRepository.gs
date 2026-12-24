/**
 * ShiftRepository — Pengelolaan Master Shift Kerja
 */
var ShiftRepository = (function () {
  var repo = BaseRepository.create(SheetSchema.SHEETS.SHIFTS);

  function findByCode(code) {
    var norm = String(code || '').trim().toUpperCase();
    return repo.findOne(function (s) { return String(s.code || '').toUpperCase() === norm; });
  }

  return Object.assign({}, repo, { findByCode: findByCode });
})();
