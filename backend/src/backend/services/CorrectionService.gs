/**
 * CorrectionService — Pengajuan & Persetujuan Koreksi Absensi
 */
var CorrectionService = (function () {
  var VALID_TYPES = ['MISSED_CHECKIN', 'MISSED_CHECKOUT', 'TIME_ADJUSTMENT', 'LOCATION_ISSUE'];

  function toDto_(c, empMap) {
    var emp = empMap ? (empMap[c.employee_id] || {}) : {};
    return {
      id: c.id,
      attendanceId: c.attendance_id || null,
      employeeId: c.employee_id,
      employeeName: emp.full_name || '-',
      employeeCode: emp.employee_code || '-',
      targetDate: c.target_date,
      correctionType: c.correction_type,
      requestedCheckinTime: c.requested_checkin_time || null,
      requestedCheckoutTime: c.requested_checkout_time || null,
      requestedOfficeId: c.requested_office_id || null,
      reason: c.reason,
      evidenceFileId: c.evidence_file_id || null,
      status: c.status,
      reviewedBy: c.reviewed_by || null,
      reviewedAt: c.reviewed_at || null,
      reviewNotes: c.review_notes || ''
    };
  }

  function create(ctx, payload) {
    var p = payload || {};
    var emp = EmployeeRepository.findById(ctx.session.employeeId);
    if (!emp) throw ResponseUtil.createAppError('NOT_FOUND', 'Profil karyawan tidak ditemukan.');

    if (VALID_TYPES.indexOf(p.correctionType) === -1) {
      throw ResponseUtil.createAppError('VALIDATION_ERROR', 'Jenis koreksi tidak valid.');
    }
    var todayYmd = DateUtil.formatYmd(new Date());
    if (!p.targetDate || p.targetDate > todayYmd) {
      throw ResponseUtil.createAppError('VALIDATION_ERROR', 'Tanggal koreksi tidak boleh di masa depan.');
    }
    var lookbackMax = SettingRepository.getValue('MAX_CORRECTION_LOOKBACK_DAYS', AppConfig.DEFAULTS.MAX_CORRECTION_LOOKBACK_DAYS);
    var daysBack = DateUtil.diffDaysInclusive(p.targetDate, todayYmd) - 1;
    if (daysBack > lookbackMax) {
      throw ResponseUtil.createAppError('VALIDATION_ERROR', 'Koreksi hanya dapat diajukan maksimal ' + lookbackMax + ' hari ke belakang.');
    }
    var reason = String(p.reason || '').trim();
    if (reason.length < 5) {
      throw ResponseUtil.createAppError('VALIDATION_ERROR', 'Alasan koreksi minimal 5 karakter.');
    }

    var idemKey = p.idempotencyKey ? 'idem_cr_' + emp.id + '_' + String(p.idempotencyKey) : null;
    if (idemKey) {
      var cached = CacheUtil.getJson(idemKey);
      if (cached) return cached;
    }

    var existingAtt = AttendanceRepository.findByEmployeeAndDate(emp.id, p.targetDate);
    var created = AttendanceCorrectionRepository.insert({
      id: UuidUtil.generate(),
      attendance_id: existingAtt ? existingAtt.id : '',
      employee_id: emp.id,
      target_date: p.targetDate,
      correction_type: p.correctionType,
      requested_checkin_time: p.requestedCheckinTime || '',
      requested_checkout_time: p.requestedCheckoutTime || '',
      requested_office_id: p.requestedOfficeId || emp.default_office_id,
      reason: reason,
      evidence_file_id: '',
      status: 'PENDING',
      reviewed_by: '',
      reviewed_at: '',
      review_notes: ''
    });

    var dto = toDto_(created);
    if (idemKey) CacheUtil.putJson(idemKey, dto, 600);
    AuditService.record(ctx, { action: 'CORRECTION_CREATED', entityType: 'AttendanceCorrections', entityId: created.id, after: { targetDate: p.targetDate, correctionType: p.correctionType }, status: 'SUCCESS' });
    return dto;
  }

  function listMy(ctx, payload) {
    var p = payload || {};
    var list = AttendanceCorrectionRepository.findByEmployee(ctx.session.employeeId);
    if (p.status) list = list.filter(function (c) { return c.status === p.status; });
    list.sort(function (a, b) { return String(b.created_at).localeCompare(String(a.created_at)); });
    var paged = ResponseUtil.paginate(list, p.page, p.pageSize || 10);
    return { items: paged.items.map(function (c) { return toDto_(c); }), pagination: paged.pagination };
  }

  function cancel(ctx, payload) {
    var rec = AttendanceCorrectionRepository.findById(payload.correctionId);
    if (!rec || rec.employee_id !== ctx.session.employeeId) {
      throw ResponseUtil.createAppError('NOT_FOUND', 'Pengajuan koreksi tidak ditemukan.');
    }
    if (rec.status !== 'PENDING') {
      throw ResponseUtil.createAppError('CONFLICT', 'Hanya koreksi berstatus Menunggu yang dapat dibatalkan.');
    }
    var updated = AttendanceCorrectionRepository.updateById(rec.id, { status: 'CANCELLED' });
    AuditService.record(ctx, { action: 'CORRECTION_CANCELLED', entityType: 'AttendanceCorrections', entityId: rec.id, status: 'SUCCESS' });
    return toDto_(updated);
  }

  function listAllAdmin(ctx, payload) {
    var p = payload || {};
    var empMap = {};
    EmployeeRepository.findAll().forEach(function (e) { empMap[e.id] = e; });
    var list = AttendanceCorrectionRepository.findAll();
    if (p.status) list = list.filter(function (c) { return c.status === p.status; });
    list.sort(function (a, b) { return String(b.created_at).localeCompare(String(a.created_at)); });
    var paged = ResponseUtil.paginate(list, p.page, p.pageSize || 10);
    return { items: paged.items.map(function (c) { return toDto_(c, empMap); }), pagination: paged.pagination };
  }

  function reviewAdmin(ctx, payload) {
    var p = payload || {};
    if (p.decision !== 'APPROVED' && p.decision !== 'REJECTED') {
      throw ResponseUtil.createAppError('VALIDATION_ERROR', 'Keputusan harus APPROVED atau REJECTED.');
    }
    return LockUtil.withScriptLock(function () {
      BaseRepository.resetMemo();
      var rec = AttendanceCorrectionRepository.findById(p.correctionId);
      if (!rec) throw ResponseUtil.createAppError('NOT_FOUND', 'Pengajuan koreksi tidak ditemukan.');
      if (rec.status !== 'PENDING') throw ResponseUtil.createAppError('CONFLICT', 'Koreksi ini sudah ditinjau sebelumnya.');

      if (rec.employee_id === ctx.session.employeeId) {
        var adminRole = RoleRepository.findByCode('ADMIN');
        var otherActiveAdmin = UserRepository.findOne(function (u) {
          return u.role_id === adminRole.id && u.status === 'ACTIVE' && u.id !== ctx.session.userId;
        });
        if (otherActiveAdmin) {
          throw ResponseUtil.createAppError('FORBIDDEN', 'Koreksi absensi milik sendiri wajib ditinjau oleh Administrator lain.');
        }
      }

      var updated = AttendanceCorrectionRepository.updateById(rec.id, {
        status: p.decision,
        reviewed_by: ctx.session.userId,
        reviewed_at: DateUtil.formatIso(new Date()),
        review_notes: String(p.reviewNotes || '').trim()
      }, { inLock: true });

      if (p.decision === 'APPROVED') {
        var emp = EmployeeRepository.findById(rec.employee_id);
        var shift = ShiftRepository.findById(emp.default_shift_id);
        var att = AttendanceRepository.findByEmployeeAndDate(emp.id, rec.target_date);

        var finalIn = rec.requested_checkin_time || (att ? att.checkin_time : '');
        var finalOut = rec.requested_checkout_time || (att ? att.checkout_time : '');
        var durMin = 0;
        if (finalIn && finalOut) {
          var rawDur = Math.max(0, DateUtil.diffMinutes(new Date(finalOut), new Date(finalIn)));
          var brk = shift ? Number(shift.break_duration_minutes || 0) : 0;
          durMin = rawDur > brk + 60 ? rawDur - brk : rawDur;
        }

        if (!att) {
          att = AttendanceRepository.insert({
            id: UuidUtil.generate(),
            employee_id: emp.id,
            schedule_id: '',
            office_id: rec.requested_office_id || emp.default_office_id,
            shift_id: emp.default_shift_id,
            attendance_date: rec.target_date,
            checkin_time: finalIn,
            checkin_lat: '', checkin_lng: '', checkin_accuracy_m: '', checkin_distance_m: '', checkin_photo_file_id: '',
            checkout_time: finalOut,
            checkout_lat: '', checkout_lng: '', checkout_accuracy_m: '', checkout_distance_m: '', checkout_photo_file_id: '',
            status: 'CORRECTED',
            late_minutes: 0,
            early_leave_minutes: 0,
            work_duration_minutes: durMin,
            is_outside_radius: rec.correction_type === 'LOCATION_ISSUE',
            anomaly_flags: '',
            device_info: '',
            notes: 'Koreksi disetujui Admin: ' + (p.reviewNotes || rec.reason)
          }, { inLock: true });
        } else {
          var beforeAtt = Object.assign({}, att);
          att = AttendanceRepository.updateById(att.id, {
            checkin_time: finalIn,
            checkout_time: finalOut,
            status: 'CORRECTED',
            work_duration_minutes: durMin,
            notes: 'Koreksi disetujui Admin: ' + (p.reviewNotes || rec.reason)
          }, { inLock: true });
          AuditService.record(ctx, { action: 'ATTENDANCE_CORRECTED', entityType: 'Attendance', entityId: att.id, before: beforeAtt, after: att, status: 'SUCCESS' });
        }
      }

      AuditService.record(ctx, {
        action: p.decision === 'APPROVED' ? 'CORRECTION_APPROVED' : 'CORRECTION_REJECTED',
        entityType: 'AttendanceCorrections', entityId: rec.id,
        before: { status: 'PENDING' }, after: { status: p.decision }, status: 'SUCCESS'
      });

      return toDto_(updated);
    });
  }

  return {
    create: create,
    listMy: listMy,
    cancel: cancel,
    listAllAdmin: listAllAdmin,
    reviewAdmin: reviewAdmin
  };
})();
