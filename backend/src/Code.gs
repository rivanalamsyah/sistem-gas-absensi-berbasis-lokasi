/**
 * Entry Point Backend Google Apps Script (Headless API Architecture)
 * - Frontend di-host secara independen di Firebase Hosting (custom domain).
 * - Komunikasi HTTP melalui doPost(e) -> ContentService JSON.
 * - Mendukung Mode 1 (Direct GAS Simple Request) & Mode 2 (Cloud Function API Gateway dengan GATEWAY_SECRET + Firebase ID Token).
 */

function doGet() {
  var payload = {
    success: true,
    service: 'nusantara-presence-gas-backend',
    status: 'healthy',
    serverTime: DateUtil.formatIso(new Date())
  };
  return ContentService.createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  var correlationId = UuidUtil.generate();
  try {
    var rawBody = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    var request;
    try {
      request = JSON.parse(rawBody);
    } catch (parseErr) {
      var badRes = ResponseUtil.error('VALIDATION_ERROR', 'Body JSON tidak valid.', null, correlationId);
      return ContentService.createTextOutput(JSON.stringify(badRes))
        .setMimeType(ContentService.MimeType.JSON);
    }

    var gatewayVerified = false;
    if (AppConfig.isGatewaySecretRequired()) {
      var expectedSecret = AppConfig.getGatewaySecret();
      if (!request.gatewaySecret || !CryptoUtil.constantTimeEquals(String(request.gatewaySecret), expectedSecret)) {
        AuditService.record({ correlationId: correlationId }, {
          action: 'GATEWAY_SECRET_REJECTED',
          entityType: 'API',
          entityId: String(request.action || ''),
          status: 'DENIED'
        });
        var denied = ResponseUtil.error('FORBIDDEN', 'Akses langsung ke backend ditolak. Gunakan API Gateway resmi.', null, correlationId);
        return ContentService.createTextOutput(JSON.stringify(denied))
          .setMimeType(ContentService.MimeType.JSON);
      }
      gatewayVerified = true;
    } else if (request.gatewaySecret && AppConfig.getOptionalProp('GATEWAY_SECRET', '')) {
      gatewayVerified = CryptoUtil.constantTimeEquals(String(request.gatewaySecret), AppConfig.getOptionalProp('GATEWAY_SECRET', ''));
    }

    request._gatewayVerified = gatewayVerified;
    var resObj = apiDispatch(request, correlationId);
    return ContentService.createTextOutput(JSON.stringify(resObj))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    var errRes = ResponseUtil.error('INTERNAL_ERROR', 'Terjadi kesalahan saat memproses permintaan.', null, correlationId);
    return ContentService.createTextOutput(JSON.stringify(errRes))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function setupDatabaseAndSeed() {
  return DatabaseSetup.setupDatabaseAndSeed();
}

function scheduledDailyBackup() {
  return DataLifecycleService.runScheduledBackup({ correlationId: UuidUtil.generate() });
}

function scheduledMonthlyRetention() {
  return DataLifecycleService.runDataRetentionArchive({ correlationId: UuidUtil.generate() });
}

var ACTION_HANDLERS = {
  // Auth
  'auth.login': function (ctx, p) { return AuthService.login(ctx, p); },
  'auth.firebaseLogin': function (ctx, p) { return AuthService.loginWithVerifiedFirebase(ctx, p); },
  'auth.logout': function (ctx) { return AuthService.logout(ctx); },
  'auth.getSession': function (ctx) { return AuthService.getSession(ctx); },
  'auth.changePassword': function (ctx, p) { return AuthService.changePassword(ctx, p); },

  // Employee Self-Service
  'attendance.getTodayStatus': function (ctx) { return AttendanceService.getTodayStatus(ctx); },
  'attendance.checkIn': function (ctx, p) { return AttendanceService.checkIn(ctx, p); },
  'attendance.checkOut': function (ctx, p) { return AttendanceService.checkOut(ctx, p); },
  'attendance.getMyHistory': function (ctx, p) { return AttendanceService.getMyHistory(ctx, p); },
  'schedule.getMySchedule': function (ctx) { return ShiftScheduleService.getMySchedule(ctx); },
  'leave.create': function (ctx, p) { return LeaveService.create(ctx, p); },
  'leave.listMy': function (ctx, p) { return LeaveService.listMy(ctx, p); },
  'leave.cancel': function (ctx, p) { return LeaveService.cancel(ctx, p); },
  'correction.create': function (ctx, p) { return CorrectionService.create(ctx, p); },
  'correction.listMy': function (ctx, p) { return CorrectionService.listMy(ctx, p); },
  'correction.cancel': function (ctx, p) { return CorrectionService.cancel(ctx, p); },
  'files.getPreview': function (ctx, p) { return DriveStorageService.getAuthorizedPreview(ctx, p); },

  // Admin Operations
  'admin.dashboard.summary': function (ctx, p) { return ReportService.getDashboardSummary(ctx, p); },
  'admin.attendance.list': function (ctx, p) { return AttendanceService.listAllAdmin(ctx, p); },
  'admin.attendance.upsertManual': function (ctx, p) { return AttendanceService.upsertManualAdmin(ctx, p); },
  'admin.employees.list': function (ctx, p) { return EmployeeService.list(ctx, p); },
  'admin.employees.save': function (ctx, p) { return EmployeeService.save(ctx, p); },
  'admin.departments.list': function () { return OrganizationService.listDepartments(); },
  'admin.departments.save': function (ctx, p) { return OrganizationService.saveDepartment(ctx, p); },
  'admin.offices.list': function () { return OrganizationService.listOffices(); },
  'admin.offices.save': function (ctx, p) { return OrganizationService.saveOffice(ctx, p); },
  'admin.shifts.list': function () { return ShiftScheduleService.listShifts(); },
  'admin.shifts.save': function (ctx, p) { return ShiftScheduleService.saveShift(ctx, p); },
  'admin.schedules.list': function () { return ShiftScheduleService.listSchedulesAdmin(); },
  'admin.schedules.bulkAssign': function (ctx, p) { return ShiftScheduleService.bulkAssign(ctx, p); },
  'admin.holidays.list': function () { return OrganizationService.listHolidays(); },
  'admin.holidays.save': function (ctx, p) { return OrganizationService.saveHoliday(ctx, p); },
  'admin.holidays.delete': function (ctx, p) { return OrganizationService.deleteHoliday(ctx, p); },
  'admin.leave.listAll': function (ctx, p) { return LeaveService.listAllAdmin(ctx, p); },
  'admin.leave.review': function (ctx, p) { return LeaveService.reviewAdmin(ctx, p); },
  'admin.correction.listAll': function (ctx, p) { return CorrectionService.listAllAdmin(ctx, p); },
  'admin.correction.review': function (ctx, p) { return CorrectionService.reviewAdmin(ctx, p); },
  'admin.reports.monthlySummary': function (ctx, p) { return ReportService.getMonthlySummary(ctx, p); },
  'admin.reports.exportCsv': function (ctx, p) { return ReportService.exportCsv(ctx, p); },
  'admin.reports.exportPdf': function (ctx, p) { return ReportService.exportPdf(ctx, p); },
  'admin.users.list': function () { return AuthService.listUsers(); },
  'admin.users.updateStatusAndRole': function (ctx, p) { return AuthService.updateStatusAndRole(ctx, p); },
  'admin.users.resetPassword': function (ctx, p) { return AuthService.resetPassword(ctx, p); },
  'admin.audit.list': function (ctx, p) { return SettingService.listAuditLogs(ctx, p); },
  'admin.settings.list': function () { return SettingService.list(); },
  'admin.settings.updateBulk': function (ctx, p) { return SettingService.updateBulk(ctx, p); },
  'admin.system.health': function () { return DataLifecycleService.getSystemHealth(); },
  'admin.system.runBackup': function (ctx) { return DataLifecycleService.runScheduledBackup(ctx); },
  'admin.system.runArchive': function (ctx) { return DataLifecycleService.runDataRetentionArchive(ctx); },
  'admin.system.restoreFromBackup': function (ctx, p) { return DataLifecycleService.restoreFromBackup(ctx, p); }
};

function apiDispatch(request, existingCorrelationId) {
  var correlationId = existingCorrelationId || UuidUtil.generate();
  BaseRepository.resetMemo();

  try {
    var req = request || {};
    var action = String(req.action || '');
    var token = req.token || null;
    var payload = req.payload || {};
    var ctx = {
      correlationId: correlationId,
      clientMeta: req.clientMeta || null,
      gatewayVerified: Boolean(req._gatewayVerified),
      verifiedFirebaseIdentity: req._gatewayVerified ? (req.verifiedFirebaseIdentity || null) : null,
      session: null,
      sessionId: null
    };

    RateLimitMiddleware.enforce(ctx, action, payload, token);
    AuthMiddleware.authenticate(ctx, action, token);
    RbacMiddleware.authorize(ctx, action);
    ValidationMiddleware.validate(action, payload);

    var handler = ACTION_HANDLERS[action];
    if (!handler) {
      throw ResponseUtil.createAppError('NOT_FOUND', 'Endpoint "' + action + '" tidak ditemukan.');
    }

    var result = handler(ctx, payload);
    if (result && result.pagination && Array.isArray(result.items)) {
      return ResponseUtil.ok({ items: result.items }, correlationId, result.pagination);
    }
    return ResponseUtil.ok(result, correlationId);
  } catch (err) {
    var code = err.appCode || err.code || 'INTERNAL_ERROR';
    var msg = err.appCode || err.code ? err.message : 'Terjadi kesalahan internal pada server.';
    if (code === 'INTERNAL_ERROR') {
      Logger.log('[' + correlationId + '] Internal Error: ' + err.message + '\n' + (err.stack || ''));
    }
    return ResponseUtil.error(code, msg, err.details || null, correlationId);
  }
}
