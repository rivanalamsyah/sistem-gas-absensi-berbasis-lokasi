/**
 * UserRepository — Pengelolaan Data Akun Login (Users)
 */
var UserRepository = (function () {
  var repo = BaseRepository.create(SheetSchema.SHEETS.USERS);

  function findByUsername(username) {
    if (!username) return null;
    var norm = String(username).trim().toLowerCase();
    return repo.findOne(function (u) {
      return String(u.username || '').trim().toLowerCase() === norm;
    });
  }

  function findByEmployeeId(employeeId) {
    return repo.findOne(function (u) {
      return u.employee_id === employeeId;
    });
  }

  function sanitize(user) {
    if (!user) return null;
    return {
      id: user.id,
      employee_id: user.employee_id,
      role_id: user.role_id,
      username: user.username,
      status: user.status,
      failed_login_attempts: Number(user.failed_login_attempts || 0),
      locked_until: user.locked_until || '',
      must_change_password: user.must_change_password === true || user.must_change_password === 'TRUE' || user.must_change_password === 'true',
      last_login_at: user.last_login_at || '',
      created_at: user.created_at,
      updated_at: user.updated_at
    };
  }

  return Object.assign({}, repo, {
    findByUsername: findByUsername,
    findByEmployeeId: findByEmployeeId,
    sanitize: sanitize
  });
})();
