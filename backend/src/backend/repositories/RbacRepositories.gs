/**
 * RoleRepository, PermissionRepository, dan RolePermissionRepository
 */
var RoleRepository = (function () {
  var repo = BaseRepository.create(SheetSchema.SHEETS.ROLES);

  function findByCode(code) {
    return repo.findOne(function (r) {
      return r.code === code;
    });
  }

  return Object.assign({}, repo, { findByCode: findByCode });
})();

var PermissionRepository = (function () {
  var repo = BaseRepository.create(SheetSchema.SHEETS.PERMISSIONS);
  return Object.assign({}, repo);
})();

var RolePermissionRepository = (function () {
  var repo = BaseRepository.create(SheetSchema.SHEETS.ROLE_PERMISSIONS);

  function getPermissionCodesForRole(roleId) {
    var mappings = repo.findWhere(function (rp) { return rp.role_id === roleId; });
    var allPerms = PermissionRepository.findAll();
    var permById = {};
    allPerms.forEach(function (p) { permById[p.id] = p.code; });
    var codes = [];
    mappings.forEach(function (m) {
      if (permById[m.permission_id]) codes.push(permById[m.permission_id]);
    });
    return codes;
  }

  return Object.assign({}, repo, { getPermissionCodesForRole: getPermissionCodesForRole });
})();
