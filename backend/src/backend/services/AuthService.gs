/**
 * AuthService — Login, Lockout Brute-Force, Sesi CacheService, Ganti Sandi & Manajemen Akun
 */
var AuthService = (function () {
  function login(ctx, payload) {
    var username = String((payload && payload.username) || '').trim().toLowerCase();
    var password = String((payload && payload.password) || '');

    if (!username || !password) {
      throw ResponseUtil.createAppError('VALIDATION_ERROR', 'Email dan kata sandi wajib diisi.');
    }

    var user = UserRepository.findByUsername(username);
    if (!user) {
      AuditService.record(ctx, { action: 'AUTH_LOGIN_FAILED', entityType: 'Users', after: { username: username, reason: 'not_found' }, status: 'FAILURE' });
      throw ResponseUtil.createAppError('UNAUTHORIZED', 'Email atau kata sandi tidak sesuai.');
    }

    // Cek kunci sementara
    if (user.status === 'INACTIVE') {
      AuditService.record(ctx, { actorUserId: user.id, action: 'AUTH_LOGIN_DENIED_INACTIVE', entityType: 'Users', entityId: user.id, status: 'DENIED' });
      throw ResponseUtil.createAppError('ACCOUNT_LOCKED', 'Akun Anda dinonaktifkan. Hubungi Administrator.');
    }

    if (user.status === 'LOCKED') {
      if (user.locked_until && new Date(user.locked_until).getTime() > Date.now()) {
        throw ResponseUtil.createAppError('ACCOUNT_LOCKED', 'Akun terkunci sementara akibat percobaan gagal berulang. Coba lagi nanti atau hubungi Admin.');
      }
      if (!user.locked_until) {
        throw ResponseUtil.createAppError('ACCOUNT_LOCKED', 'Akun terkunci oleh Administrator. Hubungi HR/Admin.');
      }
      // Auto-unlock jika masa kunci sementara sudah lewat
      user = UserRepository.updateById(user.id, { status: 'ACTIVE', failed_login_attempts: 0, locked_until: '' });
    }

    var valid = CryptoUtil.verifyPassword(password, user.password_salt, user.password_hash);
    if (!valid) {
      var maxAttempts = SettingRepository.getValue('MAX_FAILED_LOGIN_ATTEMPTS', AppConfig.DEFAULTS.MAX_FAILED_LOGIN_ATTEMPTS);
      var fails = Number(user.failed_login_attempts || 0) + 1;
      var patch = { failed_login_attempts: fails };
      if (fails >= maxAttempts) {
        var lockUntil = new Date(Date.now() + AppConfig.DEFAULTS.ACCOUNT_LOCK_MINUTES * 60000);
        patch.status = 'LOCKED';
        patch.locked_until = DateUtil.formatIso(lockUntil);
        UserRepository.updateById(user.id, patch);
        AuditService.record(ctx, { actorUserId: user.id, action: 'AUTH_ACCOUNT_LOCKED', entityType: 'Users', entityId: user.id, after: { fails: fails }, status: 'DENIED' });
        throw ResponseUtil.createAppError('ACCOUNT_LOCKED', 'Terlalu banyak salah kata sandi. Akun dikunci selama ' + AppConfig.DEFAULTS.ACCOUNT_LOCK_MINUTES + ' menit.');
      }
      UserRepository.updateById(user.id, patch);
      AuditService.record(ctx, { actorUserId: user.id, action: 'AUTH_LOGIN_FAILED', entityType: 'Users', entityId: user.id, after: { fails: fails }, status: 'FAILURE' });
      throw ResponseUtil.createAppError('UNAUTHORIZED', 'Email atau kata sandi tidak sesuai.');
    }

    var emp = EmployeeRepository.findById(user.employee_id);
    var role = RoleRepository.findById(user.role_id);
    if (!emp || !role || (role.code !== 'ADMIN' && role.code !== 'EMPLOYEE')) {
      throw ResponseUtil.createAppError('FORBIDDEN', 'Konfigurasi profil atau role akun tidak valid.');
    }
    if (emp.employment_status !== 'ACTIVE' && emp.employment_status !== 'PROBATION') {
      throw ResponseUtil.createAppError('ACCOUNT_LOCKED', 'Status kepegawaian Anda saat ini tidak aktif untuk masuk ke sistem.');
    }

    var dept = DepartmentRepository.findById(emp.department_id);
    var permissions = RolePermissionRepository.getPermissionCodesForRole(role.id);
    var nowIso = DateUtil.formatIso(new Date());

    UserRepository.updateById(user.id, {
      failed_login_attempts: 0,
      locked_until: '',
      last_login_at: nowIso
    });

    var sessionId = UuidUtil.generate();
    var ttlMin = Math.min(360, Math.max(15, SettingRepository.getValue('SESSION_TTL_MINUTES', 360)));
    var sessionObj = {
      userId: user.id,
      employeeId: emp.id,
      employeeCode: emp.employee_code,
      fullName: emp.full_name,
      email: emp.email,
      jobTitle: emp.job_title,
      departmentId: emp.department_id,
      departmentName: dept ? dept.name : '-',
      roleId: role.id,
      roleCode: role.code,
      roleName: role.name,
      permissions: permissions,
      mustChangePassword: user.must_change_password === true || user.must_change_password === 'TRUE' || user.must_change_password === 'true',
      issuedAtMs: Date.now()
    };

    CacheUtil.putJson('sess_' + sessionId, sessionObj, ttlMin * 60);
    var signedToken = CryptoUtil.signSessionId(sessionId);

    ctx.session = sessionObj;
    AuditService.record(ctx, { action: 'AUTH_LOGIN_SUCCESS', entityType: 'Users', entityId: user.id, status: 'SUCCESS' });

    return {
      token: signedToken,
      session: sessionObj
    };
  }

  /**
   * Login menggunakan identitas Firebase Authentication yang SUDAH diverifikasi
   * secara kriptografis oleh Cloud Function API Gateway (diotentikasi via GATEWAY_SECRET).
   */
  function loginWithVerifiedFirebase(ctx, payload) {
    if (!ctx.gatewayVerified || !ctx.verifiedFirebaseIdentity || !ctx.verifiedFirebaseIdentity.email) {
      AuditService.record(ctx, { action: 'AUTH_FIREBASE_UNVERIFIED_REJECTED', entityType: 'Users', status: 'DENIED' });
      throw ResponseUtil.createAppError('FORBIDDEN', 'Identitas Firebase hanya dapat diterima melalui API Gateway terverifikasi.');
    }
    var fb = ctx.verifiedFirebaseIdentity;
    if (!fb.emailVerified) {
      throw ResponseUtil.createAppError('FORBIDDEN', 'Email akun Firebase Anda belum terverifikasi.');
    }
    var user = UserRepository.findByUsername(String(fb.email).trim().toLowerCase());
    if (!user || user.status !== 'ACTIVE') {
      AuditService.record(ctx, { action: 'AUTH_FIREBASE_USER_NOT_ACTIVE', entityType: 'Users', after: { email: fb.email }, status: 'DENIED' });
      throw ResponseUtil.createAppError('UNAUTHORIZED', 'Akun karyawan tidak terdaftar atau tidak aktif di database perusahaan.');
    }
    var emp = EmployeeRepository.findById(user.employee_id);
    var role = RoleRepository.findById(user.role_id);
    if (!emp || !role || (role.code !== 'ADMIN' && role.code !== 'EMPLOYEE')) {
      throw ResponseUtil.createAppError('FORBIDDEN', 'Konfigurasi role akun tidak valid.');
    }
    var dept = DepartmentRepository.findById(emp.department_id);
    var permissions = RolePermissionRepository.getPermissionCodesForRole(role.id);
    UserRepository.updateById(user.id, { last_login_at: DateUtil.formatIso(new Date()) });

    var sessionId = UuidUtil.generate();
    var ttlMin = Math.min(360, Math.max(15, SettingRepository.getValue('SESSION_TTL_MINUTES', 360)));
    var sessionObj = {
      userId: user.id,
      firebaseUid: fb.uid,
      employeeId: emp.id,
      employeeCode: emp.employee_code,
      fullName: emp.full_name,
      email: emp.email,
      jobTitle: emp.job_title,
      departmentId: emp.department_id,
      departmentName: dept ? dept.name : '-',
      roleId: role.id,
      roleCode: role.code,
      roleName: role.name,
      permissions: permissions,
      mustChangePassword: false,
      issuedAtMs: Date.now()
    };
    CacheUtil.putJson('sess_' + sessionId, sessionObj, ttlMin * 60);
    ctx.session = sessionObj;
    AuditService.record(ctx, { action: 'AUTH_FIREBASE_LOGIN_SUCCESS', entityType: 'Users', entityId: user.id, after: { uid: fb.uid }, status: 'SUCCESS' });
    return { token: CryptoUtil.signSessionId(sessionId), session: sessionObj };
  }

  function logout(ctx) {
    if (ctx.sessionId) {
      CacheUtil.remove('sess_' + ctx.sessionId);
    }
    AuditService.record(ctx, { action: 'AUTH_LOGOUT', entityType: 'Users', entityId: ctx.session.userId, status: 'SUCCESS' });
    return { loggedOut: true };
  }

  function getSession(ctx) {
    return { session: ctx.session };
  }

  function revokeUserSessions(userId) {
    CacheUtil.putJson('revoked_user_' + userId, { ts: Date.now() }, 21600);
  }

  function changePassword(ctx, payload) {
    var cur = String((payload && payload.currentPassword) || '');
    var nw = String((payload && payload.newPassword) || '');
    if (!cur || nw.length < 8) {
      throw ResponseUtil.createAppError('VALIDATION_ERROR', 'Kata sandi baru minimal 8 karakter.');
    }
    var user = UserRepository.findById(ctx.session.userId);
    if (!user || !CryptoUtil.verifyPassword(cur, user.password_salt, user.password_hash)) {
      throw ResponseUtil.createAppError('UNAUTHORIZED', 'Kata sandi saat ini tidak sesuai.');
    }
    var newSalt = CryptoUtil.generateSalt();
    var newHash = CryptoUtil.hashPassword(nw, newSalt);
    UserRepository.updateById(user.id, {
      password_salt: newSalt,
      password_hash: newHash,
      must_change_password: false
    });
    AuditService.record(ctx, { action: 'AUTH_PASSWORD_CHANGED', entityType: 'Users', entityId: user.id, status: 'SUCCESS' });
    return { updated: true };
  }

  function listUsers() {
    var users = UserRepository.findAll();
    var emps = EmployeeRepository.findAll();
    var roles = RoleRepository.findAll();
    var empMap = {};
    var roleMap = {};
    emps.forEach(function (e) { empMap[e.id] = e; });
    roles.forEach(function (r) { roleMap[r.id] = r; });

    return {
      items: users.map(function (u) {
        var clean = UserRepository.sanitize(u);
        var e = empMap[u.employee_id] || {};
        var r = roleMap[u.role_id] || {};
        return Object.assign(clean, {
          employeeCode: e.employee_code || '-',
          fullName: e.full_name || '-',
          roleCode: r.code || 'EMPLOYEE',
          roleName: r.name || 'Karyawan',
          lastLoginAt: clean.last_login_at,
          failedLoginAttempts: clean.failed_login_attempts,
          mustChangePassword: clean.must_change_password
        });
      })
    };
  }

  function updateStatusAndRole(ctx, payload) {
    var userId = payload.userId;
    var user = UserRepository.findById(userId);
    if (!user) throw ResponseUtil.createAppError('NOT_FOUND', 'Akun pengguna tidak ditemukan.');

    var adminRole = RoleRepository.findByCode('ADMIN');
    var empRole = RoleRepository.findByCode('EMPLOYEE');
    var newRoleCode = payload.roleCode;
    var newStatus = payload.status;

    if (newRoleCode && newRoleCode !== 'ADMIN' && newRoleCode !== 'EMPLOYEE') {
      throw ResponseUtil.createAppError('VALIDATION_ERROR', 'Role sistem hanya ADMIN atau EMPLOYEE.');
    }
    if (newStatus && ['ACTIVE', 'LOCKED', 'INACTIVE'].indexOf(newStatus) === -1) {
      throw ResponseUtil.createAppError('VALIDATION_ERROR', 'Status akun tidak valid.');
    }

    // Proteksi agar Admin aktif terakhir tidak bisa dinonaktifkan atau diturunkan
    var allUsers = UserRepository.findAll();
    var activeAdmins = allUsers.filter(function (u) {
      return u.role_id === adminRole.id && u.status === 'ACTIVE';
    });
    var targetIsActiveAdmin = user.role_id === adminRole.id && user.status === 'ACTIVE';
    if (targetIsActiveAdmin && activeAdmins.length <= 1 && ((newStatus && newStatus !== 'ACTIVE') || newRoleCode === 'EMPLOYEE')) {
      throw ResponseUtil.createAppError('CONFLICT', 'Tidak dapat menonaktifkan atau menurunkan satu-satunya Administrator yang masih aktif.');
    }

    var before = UserRepository.sanitize(user);
    var patch = {};
    if (newStatus) {
      patch.status = newStatus;
      if (newStatus === 'ACTIVE') {
        patch.failed_login_attempts = 0;
        patch.locked_until = '';
      }
    }
    if (newRoleCode) {
      patch.role_id = newRoleCode === 'ADMIN' ? adminRole.id : empRole.id;
    }
    var updated = UserRepository.updateById(userId, patch);
    revokeUserSessions(userId);
    AuditService.record(ctx, {
      action: 'USER_UPDATED', entityType: 'Users', entityId: userId,
      before: before, after: UserRepository.sanitize(updated), status: 'SUCCESS'
    });
    return UserRepository.sanitize(updated);
  }

  function resetPassword(ctx, payload) {
    var userId = payload.userId;
    var user = UserRepository.findById(userId);
    if (!user) throw ResponseUtil.createAppError('NOT_FOUND', 'Akun pengguna tidak ditemukan.');

    var tempPwd = String(payload.temporaryPassword || '').trim();
    if (!tempPwd) {
      tempPwd = 'Tmp-' + UuidUtil.generate().substring(0, 8) + '!';
    }
    if (tempPwd.length < 8) {
      throw ResponseUtil.createAppError('VALIDATION_ERROR', 'Kata sandi sementara minimal 8 karakter.');
    }

    var salt = CryptoUtil.generateSalt();
    var hash = CryptoUtil.hashPassword(tempPwd, salt);
    UserRepository.updateById(userId, {
      password_salt: salt,
      password_hash: hash,
      must_change_password: true,
      status: 'ACTIVE',
      failed_login_attempts: 0,
      locked_until: ''
    });
    revokeUserSessions(userId);
    AuditService.record(ctx, { action: 'USER_PASSWORD_RESET', entityType: 'Users', entityId: userId, status: 'SUCCESS' });
    return { reset: true, temporaryPasswordIssued: true, temporaryPassword: tempPwd };
  }

  return {
    login: login,
    loginWithVerifiedFirebase: loginWithVerifiedFirebase,
    logout: logout,
    getSession: getSession,
    changePassword: changePassword,
    revokeUserSessions: revokeUserSessions,
    listUsers: listUsers,
    updateStatusAndRole: updateStatusAndRole,
    resetPassword: resetPassword
  };
})();
