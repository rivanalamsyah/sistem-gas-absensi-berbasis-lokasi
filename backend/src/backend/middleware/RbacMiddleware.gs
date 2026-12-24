/**
 * RbacMiddleware — Penegakan Ketat 2 Role (ADMIN & EMPLOYEE) dan Permission Granular
 */
var RbacMiddleware = (function () {
  var ACTION_POLICY = {
    'auth.login': { public: true },
    'auth.firebaseLogin': { public: true },
    'auth.logout': { roles: ['ADMIN', 'EMPLOYEE'] },
    'auth.getSession': { roles: ['ADMIN', 'EMPLOYEE'] },
    'auth.changePassword': { roles: ['ADMIN', 'EMPLOYEE'], permission: 'auth:change_password' },

    // Self-service Employee & Admin pribadi
    'attendance.getTodayStatus': { roles: ['ADMIN', 'EMPLOYEE'], permission: 'attendance:read_self' },
    'attendance.checkIn': { roles: ['ADMIN', 'EMPLOYEE'], permission: 'attendance:checkin' },
    'attendance.checkOut': { roles: ['ADMIN', 'EMPLOYEE'], permission: 'attendance:checkout' },
    'attendance.getMyHistory': { roles: ['ADMIN', 'EMPLOYEE'], permission: 'attendance:read_self' },
    'schedule.getMySchedule': { roles: ['ADMIN', 'EMPLOYEE'], permission: 'schedule:read_self' },
    'leave.create': { roles: ['ADMIN', 'EMPLOYEE'], permission: 'leave:create_self' },
    'leave.listMy': { roles: ['ADMIN', 'EMPLOYEE'], permission: 'leave:read_self' },
    'leave.cancel': { roles: ['ADMIN', 'EMPLOYEE'], permission: 'leave:cancel_self' },
    'correction.create': { roles: ['ADMIN', 'EMPLOYEE'], permission: 'correction:create_self' },
    'correction.listMy': { roles: ['ADMIN', 'EMPLOYEE'], permission: 'correction:read_self' },
    'correction.cancel': { roles: ['ADMIN', 'EMPLOYEE'], permission: 'correction:cancel_self' },
    'files.getPreview': { roles: ['ADMIN', 'EMPLOYEE'] },

    // Admin Only
    'admin.dashboard.summary': { roles: ['ADMIN'], permission: 'admin:dashboard:read' },
    'admin.attendance.list': { roles: ['ADMIN'], permission: 'admin:attendance:read_all' },
    'admin.attendance.upsertManual': { roles: ['ADMIN'], permission: 'admin:attendance:write' },
    'admin.employees.list': { roles: ['ADMIN'], permission: 'admin:employees:read' },
    'admin.employees.save': { roles: ['ADMIN'], permission: 'admin:employees:write' },
    'admin.departments.list': { roles: ['ADMIN'], permission: 'admin:departments:manage' },
    'admin.departments.save': { roles: ['ADMIN'], permission: 'admin:departments:manage' },
    'admin.offices.list': { roles: ['ADMIN'], permission: 'admin:offices:manage' },
    'admin.offices.save': { roles: ['ADMIN'], permission: 'admin:offices:manage' },
    'admin.shifts.list': { roles: ['ADMIN'], permission: 'admin:shifts:manage' },
    'admin.shifts.save': { roles: ['ADMIN'], permission: 'admin:shifts:manage' },
    'admin.schedules.list': { roles: ['ADMIN'], permission: 'admin:schedules:manage' },
    'admin.schedules.bulkAssign': { roles: ['ADMIN'], permission: 'admin:schedules:manage' },
    'admin.holidays.list': { roles: ['ADMIN'], permission: 'admin:holidays:manage' },
    'admin.holidays.save': { roles: ['ADMIN'], permission: 'admin:holidays:manage' },
    'admin.holidays.delete': { roles: ['ADMIN'], permission: 'admin:holidays:manage' },
    'admin.leave.listAll': { roles: ['ADMIN'], permission: 'admin:leave:review' },
    'admin.leave.review': { roles: ['ADMIN'], permission: 'admin:leave:review' },
    'admin.correction.listAll': { roles: ['ADMIN'], permission: 'admin:correction:review' },
    'admin.correction.review': { roles: ['ADMIN'], permission: 'admin:correction:review' },
    'admin.reports.monthlySummary': { roles: ['ADMIN'], permission: 'admin:reports:export' },
    'admin.reports.exportCsv': { roles: ['ADMIN'], permission: 'admin:reports:export' },
    'admin.reports.exportPdf': { roles: ['ADMIN'], permission: 'admin:reports:export' },
    'admin.users.list': { roles: ['ADMIN'], permission: 'admin:users:manage' },
    'admin.users.updateStatusAndRole': { roles: ['ADMIN'], permission: 'admin:users:manage' },
    'admin.users.resetPassword': { roles: ['ADMIN'], permission: 'admin:users:manage' },
    'admin.audit.list': { roles: ['ADMIN'], permission: 'admin:audit:read' },
    'admin.settings.list': { roles: ['ADMIN'], permission: 'admin:settings:manage' },
    'admin.settings.updateBulk': { roles: ['ADMIN'], permission: 'admin:settings:manage' },
    'admin.system.health': { roles: ['ADMIN'], permission: 'admin:settings:manage' },
    'admin.system.runBackup': { roles: ['ADMIN'], permission: 'admin:settings:manage' },
    'admin.system.runArchive': { roles: ['ADMIN'], permission: 'admin:settings:manage' },
    'admin.system.restoreFromBackup': { roles: ['ADMIN'], permission: 'admin:settings:manage' }
  };

  function authorize(ctx, action) {
    var policy = ACTION_POLICY[action];
    if (!policy) {
      throw ResponseUtil.createAppError('NOT_FOUND', 'Action "' + action + '" tidak terdaftar.');
    }
    if (policy.public) return;

    var session = ctx.session;
    if (!session || policy.roles.indexOf(session.roleCode) === -1) {
      AuditService.record(ctx, {
        action: 'RBAC_DENIED', entityType: 'API', entityId: action,
        after: { requiredRoles: policy.roles }, status: 'DENIED'
      });
      throw ResponseUtil.createAppError('FORBIDDEN', 'Akses ditolak: Anda tidak memiliki hak akses peran untuk tindakan ini.');
    }

    if (policy.permission && (!session.permissions || session.permissions.indexOf(policy.permission) === -1)) {
      AuditService.record(ctx, {
        action: 'RBAC_PERMISSION_DENIED', entityType: 'API', entityId: action,
        after: { requiredPermission: policy.permission }, status: 'DENIED'
      });
      throw ResponseUtil.createAppError('FORBIDDEN', 'Izin granular "' + policy.permission + '" tidak dimiliki oleh akun Anda.');
    }
  }

  return {
    authorize: authorize,
    ACTION_POLICY: ACTION_POLICY
  };
})();
