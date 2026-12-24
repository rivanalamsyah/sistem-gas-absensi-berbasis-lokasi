/**
 * LeaveService — Pengajuan & Persetujuan Izin/Sakit/Cuti
 */
var LeaveService = (function () {
  var VALID_TYPES = ['ANNUAL_LEAVE', 'SICK', 'PERMIT', 'UNPAID'];

  function toDto_(l, empMap, deptMap) {
    var emp = empMap ? (empMap[l.employee_id] || {}) : {};
    var dept = deptMap ? (deptMap[emp.department_id] || {}) : {};
    return {
      id: l.id,
      employeeId: l.employee_id,
      employeeName: emp.full_name || '-',
      employeeCode: emp.employee_code || '-',
      departmentName: dept.name || '-',
      leaveType: l.leave_type,
      startDate: l.start_date,
      endDate: l.end_date,
      totalDays: Number(l.total_days || 0),
      reason: l.reason,
      attachmentFileId: l.attachment_file_id || null,
      status: l.status,
      reviewedBy: l.reviewed_by || null,
      reviewedAt: l.reviewed_at || null,
      reviewNotes: l.review_notes || ''
    };
  }

  function countEffectiveDays_(startYmd, endYmd, officeId) {
    var total = 0;
    var cur = startYmd;
    while (cur <= endYmd) {
      var dow = DateUtil.getDayOfWeek(cur);
      var hol = HolidayRepository.findByDateAndOffice(cur, officeId);
      if (dow !== 0 && dow !== 6 && !hol) {
        total++;
      }
      cur = DateUtil.addDaysYmd(cur, 1);
    }
    return total > 0 ? total : DateUtil.diffDaysInclusive(startYmd, endYmd);
  }

  function create(ctx, payload) {
    var p = payload || {};
    var emp = EmployeeRepository.findById(ctx.session.employeeId);
    if (!emp) throw ResponseUtil.createAppError('NOT_FOUND', 'Profil karyawan tidak ditemukan.');

    if (VALID_TYPES.indexOf(p.leaveType) === -1) {
      throw ResponseUtil.createAppError('VALIDATION_ERROR', 'Jenis izin/cuti tidak valid.');
    }
    if (!p.startDate || !p.endDate || p.endDate < p.startDate) {
      throw ResponseUtil.createAppError('VALIDATION_ERROR', 'Rentang tanggal izin/cuti tidak valid.');
    }
    var reason = String(p.reason || '').trim();
    if (reason.length < 5) {
      throw ResponseUtil.createAppError('VALIDATION_ERROR', 'Alasan pengajuan minimal 5 karakter.');
    }

    var idemKey = p.idempotencyKey ? 'idem_lv_' + emp.id + '_' + String(p.idempotencyKey) : null;
    if (idemKey) {
      var cached = CacheUtil.getJson(idemKey);
      if (cached) return cached;
    }

    var existing = LeaveRequestRepository.findByEmployee(emp.id);
    for (var i = 0; i < existing.length; i++) {
      var ex = existing[i];
      if ((ex.status === 'PENDING' || ex.status === 'APPROVED') &&
          !(p.endDate < ex.start_date || p.startDate > ex.end_date)) {
        throw ResponseUtil.createAppError('CONFLICT', 'Tanggal pengajuan bertumpukan dengan pengajuan izin lain yang masih aktif.');
      }
    }

    var leaveId = UuidUtil.generate();
    var uploadedAtt = null;
    if (p.attachmentBase64) {
      uploadedAtt = DriveStorageService.saveAttachment('LeaveAttachments', emp.employee_code, leaveId, p.attachmentBase64, p.startDate);
    }

    try {
      var totalDays = countEffectiveDays_(p.startDate, p.endDate, emp.default_office_id);
      var created = LeaveRequestRepository.insert({
        id: leaveId,
        employee_id: emp.id,
        leave_type: p.leaveType,
        start_date: p.startDate,
        end_date: p.endDate,
        total_days: totalDays,
        reason: reason,
        attachment_file_id: uploadedAtt ? uploadedAtt.fileId : '',
        status: 'PENDING',
        reviewed_by: '',
        reviewed_at: '',
        review_notes: ''
      });
      var dto = toDto_(created);
      if (idemKey) CacheUtil.putJson(idemKey, dto, 600);
      AuditService.record(ctx, { action: 'LEAVE_CREATED', entityType: 'LeaveRequests', entityId: created.id, after: { leaveType: p.leaveType, totalDays: totalDays }, status: 'SUCCESS' });
      return dto;
    } catch (err) {
      if (uploadedAtt && uploadedAtt.fileId) DriveStorageService.deleteFileQuietly(uploadedAtt.fileId);
      throw err;
    }
  }

  function listMy(ctx, payload) {
    var p = payload || {};
    var list = LeaveRequestRepository.findByEmployee(ctx.session.employeeId);
    if (p.status) list = list.filter(function (l) { return l.status === p.status; });
    list.sort(function (a, b) { return String(b.created_at).localeCompare(String(a.created_at)); });
    var paged = ResponseUtil.paginate(list, p.page, p.pageSize || 10);
    return { items: paged.items.map(function (l) { return toDto_(l); }), pagination: paged.pagination };
  }

  function cancel(ctx, payload) {
    var rec = LeaveRequestRepository.findById(payload.leaveId);
    if (!rec || rec.employee_id !== ctx.session.employeeId) {
      throw ResponseUtil.createAppError('NOT_FOUND', 'Pengajuan izin tidak ditemukan.');
    }
    if (rec.status !== 'PENDING') {
      throw ResponseUtil.createAppError('CONFLICT', 'Hanya pengajuan berstatus Menunggu yang dapat dibatalkan.');
    }
    var updated = LeaveRequestRepository.updateById(rec.id, { status: 'CANCELLED' });
    AuditService.record(ctx, { action: 'LEAVE_CANCELLED', entityType: 'LeaveRequests', entityId: rec.id, before: { status: 'PENDING' }, after: { status: 'CANCELLED' }, status: 'SUCCESS' });
    return toDto_(updated);
  }

  function listAllAdmin(ctx, payload) {
    var p = payload || {};
    var empMap = {};
    var deptMap = {};
    EmployeeRepository.findAll().forEach(function (e) { empMap[e.id] = e; });
    DepartmentRepository.findAll().forEach(function (d) { deptMap[d.id] = d; });

    var list = LeaveRequestRepository.findAll();
    if (p.status) list = list.filter(function (l) { return l.status === p.status; });
    list.sort(function (a, b) { return String(b.created_at).localeCompare(String(a.created_at)); });
    var paged = ResponseUtil.paginate(list, p.page, p.pageSize || 10);
    return {
      items: paged.items.map(function (l) { return toDto_(l, empMap, deptMap); }),
      pagination: paged.pagination
    };
  }

  function reviewAdmin(ctx, payload) {
    var p = payload || {};
    if (p.decision !== 'APPROVED' && p.decision !== 'REJECTED') {
      throw ResponseUtil.createAppError('VALIDATION_ERROR', 'Keputusan harus APPROVED atau REJECTED.');
    }
    return LockUtil.withScriptLock(function () {
      BaseRepository.resetMemo();
      var rec = LeaveRequestRepository.findById(p.leaveId);
      if (!rec) throw ResponseUtil.createAppError('NOT_FOUND', 'Pengajuan izin tidak ditemukan.');
      if (rec.status !== 'PENDING') throw ResponseUtil.createAppError('CONFLICT', 'Pengajuan ini sudah ditinjau sebelumnya.');

      var isSelfReview = rec.employee_id === ctx.session.employeeId;
      if (isSelfReview) {
        var adminRole = RoleRepository.findByCode('ADMIN');
        var otherActiveAdmin = UserRepository.findOne(function (u) {
          return u.role_id === adminRole.id && u.status === 'ACTIVE' && u.id !== ctx.session.userId;
        });
        if (otherActiveAdmin) {
          throw ResponseUtil.createAppError('FORBIDDEN', 'Persetujuan diri sendiri tidak diizinkan selama masih terdapat Administrator lain yang aktif.');
        }
      }

      var updated = LeaveRequestRepository.updateById(rec.id, {
        status: p.decision,
        reviewed_by: ctx.session.userId,
        reviewed_at: DateUtil.formatIso(new Date()),
        review_notes: String(p.reviewNotes || '').trim()
      }, { inLock: true });

      if (p.decision === 'APPROVED') {
        var emp = EmployeeRepository.findById(rec.employee_id);
        var cur = rec.start_date;
        var toInsert = [];
        while (cur <= rec.end_date) {
          var dow = DateUtil.getDayOfWeek(cur);
          var hol = HolidayRepository.findByDateAndOffice(cur, emp.default_office_id);
          if (dow !== 0 && dow !== 6 && !hol) {
            var existingAtt = AttendanceRepository.findByEmployeeAndDate(emp.id, cur);
            if (!existingAtt) {
              toInsert.push({
                id: UuidUtil.generate(),
                employee_id: emp.id,
                schedule_id: '',
                office_id: emp.default_office_id,
                shift_id: emp.default_shift_id,
                attendance_date: cur,
                checkin_time: '', checkin_lat: '', checkin_lng: '', checkin_accuracy_m: '', checkin_distance_m: '', checkin_photo_file_id: '',
                checkout_time: '', checkout_lat: '', checkout_lng: '', checkout_accuracy_m: '', checkout_distance_m: '', checkout_photo_file_id: '',
                status: 'ON_LEAVE',
                late_minutes: 0, early_leave_minutes: 0, work_duration_minutes: 0,
                is_outside_radius: false, anomaly_flags: '', device_info: '',
                notes: 'Izin disetujui (' + rec.leave_type + ')'
              });
            }
          }
          cur = DateUtil.addDaysYmd(cur, 1);
        }
        if (toInsert.length) AttendanceRepository.insertBatch(toInsert, { inLock: true });
      }

      AuditService.record(ctx, {
        action: p.decision === 'APPROVED' ? 'LEAVE_APPROVED' : 'LEAVE_REJECTED',
        entityType: 'LeaveRequests', entityId: rec.id,
        before: { status: 'PENDING' }, after: { status: p.decision, reviewNotes: p.reviewNotes || '' }, status: 'SUCCESS'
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
