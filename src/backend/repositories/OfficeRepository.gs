/**
 * OfficeRepository — Pengelolaan Master Kantor & Geofence
 */
var OfficeRepository = (function () {
  var repo = BaseRepository.create(SheetSchema.SHEETS.OFFICES);

  function findByCode(code) {
    var norm = String(code || '').trim().toUpperCase();
    return repo.findOne(function (o) { return String(o.code || '').toUpperCase() === norm; });
  }

  function findActive() {
    return repo.findWhere(function (o) {
      return o.is_active === true || o.is_active === 'TRUE' || o.is_active === 'true';
    });
  }

  return Object.assign({}, repo, {
    findByCode: findByCode,
    findActive: findActive
  });
})();
