/**
 * AttendanceService — Core Attendance Engine (Check-In, Check-Out, Idempotency, Concurrency, History)
 */
var AttendanceService = (function () {
  function toOfficeDto_(o) {
    if (!o) return null;
    return {
      id: o.id, code: o.code, name: o.name, address: o.address,
      latitude: Number(o.latitude), longitude: Number(o.longitude),
      radiusMeters: Number(o.radius_meters), timezone: o.timezone || 'Asia/Jakarta',
      isActive: o.is_active === true || o.is_active === 'TRUE' || o.is_active === 'true'
    };
  }

  function toShiftDto_(s) {
    if (!s) return null;
    return {
      id: s.id, code: s.code, name: s.name, startTime: s.start_time, endTime: s.end_time,
      isOvernight: s.is_overnight === true || s.is_overnight === 'TRUE' || s.is_overnight === 'true',
      gracePeriodMinutes: Number(s.grace_period_minutes || 0),
      earlyCheckoutToleranceMinutes: Number(s.early_checkout_tolerance_minutes || 0),
      breakDurationMinutes: Number(s.break_duration_minutes || 0),
      isActive: s.is_active === true || s.is_active === 'TRUE' || s.is_active === 'true'
    };
  }

  function toAttendanceDto_(a, officeMap, shiftMap) {
    if (!a) return null;
    var off = officeMap && officeMap[a.office_id];
    var sh = shiftMap && shiftMap[a.shift_id];
    return {
      id: a.id,
      employeeId: a.employee_id,
      scheduleId: a.schedule_id || null,
      officeId: a.office_id,
      officeName: off ? off.name : '-',
      shiftId: a.shift_id,
      shiftName: sh ? sh.name : '-',
      attendanceDate: a.attendance_date,
      checkinTime: a.checkin_time || null,
      checkinLat: a.checkin_lat !== '' ? Number(a.checkin_lat) : null,
      checkinLng: a.checkin_lng !== '' ? Number(a.checkin_lng) : null,
      checkinAccuracyM: a.checkin_accuracy_m !== '' ? Number(a.checkin_accuracy_m) : null,
      checkinDistanceM: a.checkin_distance_m !== '' ? Number(a.checkin_distance_m) : null,
      checkinPhotoFileId: a.checkin_photo_file_id || null,
      checkoutTime: a.checkout_time || null,
      checkoutLat: a.checkout_lat !== '' ? Number(a.checkout_lat) : null,
      checkoutLng: a.checkout_lng !== '' ? Number(a.checkout_lng) : null,
      checkoutAccuracyM: a.checkout_accuracy_m !== '' ? Number(a.checkout_accuracy_m) : null,
      checkoutDistanceM: a.checkout_distance_m !== '' ? Number(a.checkout_distance_m) : null,
      checkoutPhotoFileId: a.checkout_photo_file_id || null,
      status: a.status,
      lateMinutes: Number(a.late_minutes || 0),
      earlyLeaveMinutes: Number(a.early_leave_minutes || 0),
      workDurationMinutes: Number(a.work_duration_minutes || 0),
      isOutsideRadius: a.is_outside_radius === true || a.is_outside_radius === 'TRUE' || a.is_outside_radius === 'true',
      anomalyFlags: a.anomaly_flags || '',
      notes: a.notes || ''
    };
  }

  function buildMaps_() {
    var offMap = {};
    var shMap = {};
    OfficeRepository.findAll().forEach(function (o) { offMap[o.id] = o; });
    ShiftRepository.findAll().forEach(function (s) { shMap[s.id] = s; });
    return { offMap: offMap, shMap: shMap };
  }

  function resolveWorkContext_(employee, ymd) {
    var sched = ScheduleRepository.findByEmployeeAndDate(employee.id, ymd);
    var officeId = sched && sched.office_id ? sched.office_id : employee.default_office_id;
    var shiftId = sched && sched.shift_id ? sched.shift_id : employee.default_shift_id;
    var office = OfficeRepository.findById(officeId);
    var shift = ShiftRepository.findById(shiftId);
    var holiday = HolidayRepository.findByDateAndOffice(ymd, officeId);
    return { sched: sched, office: office, shift: shift, holiday: holiday };
  }

  function getTodayStatus(ctx) {
    var emp = EmployeeRepository.findById(ctx.session.employeeId);
    if (!emp) throw ResponseUtil.createAppError('NOT_FOUND', 'Profil karyawan tidak ditemukan.');

    var now = DateUtil.now();
    var todayYmd = DateUtil.formatYmd(now);
    var yesterdayYmd = DateUtil.addDaysYmd(todayYmd, -1);
    var workCtx = resolveWorkContext_(emp, todayYmd);
    var maps = buildMaps_();

    // Cek record hari ini, atau record shift malam dari kemarin yang belum checkout
    var todayAtt = AttendanceRepository.findByEmployeeAndDate(emp.id, todayYmd);
    if (!todayAtt) {
      var openYesterday = AttendanceRepository.findOpenCheckIn(emp.id, todayYmd, yesterdayYmd);
      if (openYesterday) todayAtt = openYesterday;
    }

    var myAtts = AttendanceRepository.findByEmployee(emp.id);
    var monthPrefix = todayYmd.substring(0, 7);
    var monthAtts = myAtts.filter(function (a) { return String(a.attendance_date || '').indexOf(monthPrefix) === 0; });

    var myLeaves = LeaveRequestRepository.findByEmployee(emp.id).filter(function (l) {
      return l.status === 'APPROVED' && String(l.start_date || '').indexOf(monthPrefix) === 0;
    });

    var recent = myAtts
      .slice()
      .sort(function (a, b) { return String(b.attendance_date).localeCompare(String(a.attendance_date)); })
      .slice(0, 5)
      .map(function (a) { return toAttendanceDto_(a, maps.offMap, maps.shMap); });

    return {
      todayDate: todayYmd,
      employee: {
        id: emp.id, employeeCode: emp.employee_code, fullName: emp.full_name,
        email: emp.email, jobTitle: emp.job_title,
        departmentName: (DepartmentRepository.findById(emp.department_id) || {}).name || '-'
      },
      assignedOffice: toOfficeDto_(workCtx.office),
      assignedShift: toShiftDto_(workCtx.shift),
      schedule: workCtx.sched || null,
      holiday: workCtx.holiday ? { id: workCtx.holiday.id, name: workCtx.holiday.name, holidayDate: workCtx.holiday.holiday_date } : null,
      todayAttendance: toAttendanceDto_(todayAtt, maps.offMap, maps.shMap),
      offices: OfficeRepository.findActive().map(toOfficeDto_),
      monthSummary: {
        presentDays: monthAtts.filter(function (a) { return a.status === 'PRESENT' || a.status === 'CORRECTED'; }).length,
        lateDays: monthAtts.filter(function (a) { return a.status === 'LATE'; }).length,
        totalWorkMinutes: monthAtts.reduce(function (sum, a) { return sum + Number(a.work_duration_minutes || 0); }, 0),
        onLeaveDays: myLeaves.reduce(function (sum, l) { return sum + Number(l.total_days || 0); }, 0)
      },
      recentHistory: recent,
      settings: {
        maxGpsAccuracyMeters: SettingRepository.getValue('MAX_GPS_ACCURACY_METERS', AppConfig.DEFAULTS.MAX_GPS_ACCURACY_METERS),
        selfieRequiredCheckin: SettingRepository.getValue('SELFIE_REQUIRED_CHECKIN', true),
        selfieRequiredCheckout: SettingRepository.getValue('SELFIE_REQUIRED_CHECKOUT', true),
        allowAnyActiveOfficeCheckin: SettingRepository.getValue('ALLOW_ANY_ACTIVE_OFFICE_CHECKIN', false)
      }
    };
  }

  function checkIn(ctx, payload) {
    var emp = EmployeeRepository.findById(ctx.session.employeeId);
    if (!emp || (emp.employment_status !== 'ACTIVE' && emp.employment_status !== 'PROBATION')) {
      throw ResponseUtil.createAppError('FORBIDDEN', 'Status kepegawaian Anda tidak aktif untuk melakukan absensi.');
    }

    var idemKey = payload && payload.idempotencyKey ? 'idem_ci_' + emp.id + '_' + String(payload.idempotencyKey) : null;
    if (idemKey) {
      var cachedResult = CacheUtil.getJson(idemKey);
      if (cachedResult) return cachedResult;
    }

    var now = DateUtil.now();
    var todayYmd = DateUtil.formatYmd(now, AppConfig.DEFAULTS.TIMEZONE);
    var workCtx = resolveWorkContext_(emp, todayYmd);
    var targetOffice = payload.officeId ? OfficeRepository.findById(payload.officeId) : workCtx.office;
    var allowAnyOffice = SettingRepository.getValue('ALLOW_ANY_ACTIVE_OFFICE_CHECKIN', false);
    if (!allowAnyOffice && workCtx.office && targetOffice && targetOffice.id !== workCtx.office.id) {
      AuditService.record(ctx, {
        action: 'OFFICE_ASSIGNMENT_MISMATCH', entityType: 'Offices', entityId: targetOffice.id,
        after: { assignedOfficeId: workCtx.office.id, requestedOfficeId: targetOffice.id }, status: 'DENIED'
      });
      throw ResponseUtil.createAppError('FORBIDDEN', 'Anda hanya diizinkan absen di kantor tugas Anda (' + workCtx.office.name + ').');
    }
    var shift = workCtx.shift;
    if (!shift) throw ResponseUtil.createAppError('NOT_FOUND', 'Konfigurasi shift karyawan tidak ditemukan.');

    // Validasi awal sebelum upload Drive agar tidak membuang kuota Drive jika lokasi invalid
    var geoResult = GeoService.validateGeofence(ctx, {
      office: targetOffice,
      latitude: payload.latitude,
      longitude: payload.longitude,
      accuracyMeters: payload.accuracyMeters,
      clientTimestamp: payload.clientTimestamp
    });

    var selfieRequired = SettingRepository.getValue('SELFIE_REQUIRED_CHECKIN', true);
    var attendanceId = UuidUtil.generate();
    var uploadedPhoto = null;
    if (selfieRequired || payload.photoBase64) {
      uploadedPhoto = DriveStorageService.saveSelfie(emp.employee_code, 'CHECKIN', attendanceId, payload.photoBase64, todayYmd);
    }

    try {
      var createdDto = LockUtil.withScriptLock(function () {
        BaseRepository.resetMemo();
        if (idemKey) {
          var inLockCached = CacheUtil.getJson(idemKey);
          if (inLockCached) return inLockCached;
        }

        var existing = AttendanceRepository.findByEmployeeAndDate(emp.id, todayYmd);
        if (existing) {
          if (existing.status === 'ON_LEAVE') {
            throw ResponseUtil.createAppError('CONFLICT', 'Anda tercatat sedang Izin/Cuti yang disetujui pada hari ini.');
          }
          if (existing.checkin_time) {
            throw ResponseUtil.createAppError('CONFLICT', 'Anda sudah melakukan check-in hari ini.');
          }
        }

        // Hitung keterlambatan berdasarkan waktu server otoritatif
        var shiftStart = DateUtil.parseLocalDateTime(todayYmd, shift.start_time);
        var diffMin = DateUtil.diffMinutes(now, shiftStart);
        var graceMin = Number(shift.grace_period_minutes || 0);
        var lateMinutes = diffMin > graceMin ? diffMin : 0;
        var status = lateMinutes > 0 ? 'LATE' : 'PRESENT';

        var saved = AttendanceRepository.insert({
          id: attendanceId,
          employee_id: emp.id,
          schedule_id: workCtx.sched ? workCtx.sched.id : '',
          office_id: targetOffice.id,
          shift_id: shift.id,
          attendance_date: todayYmd,
          checkin_time: DateUtil.formatIso(now, targetOffice.timezone),
          checkin_lat: geoResult.latitude,
          checkin_lng: geoResult.longitude,
          checkin_accuracy_m: geoResult.accuracyMeters,
          checkin_distance_m: geoResult.distanceMeters,
          checkin_photo_file_id: uploadedPhoto ? uploadedPhoto.fileId : '',
          checkout_time: '',
          checkout_lat: '',
          checkout_lng: '',
          checkout_accuracy_m: '',
          checkout_distance_m: '',
          checkout_photo_file_id: '',
          status: status,
          late_minutes: lateMinutes,
          early_leave_minutes: 0,
          work_duration_minutes: 0,
          is_outside_radius: false,
          anomaly_flags: geoResult.anomalies.join(','),
          device_info: ctx.clientMeta ? JSON.stringify(ctx.clientMeta).substring(0, 180) : '',
          notes: ''
        }, { inLock: true });

        var maps = buildMaps_();
        var dto = toAttendanceDto_(saved, maps.offMap, maps.shMap);
        if (idemKey) CacheUtil.putJson(idemKey, dto, 600);
        return dto;
      });

      AuditService.record(ctx, {
        action: 'ATTENDANCE_CHECKIN', entityType: 'Attendance', entityId: createdDto.id,
        after: {
          officeId: targetOffice.id, distanceM: geoResult.distanceMeters,
          accuracyM: geoResult.accuracyMeters, status: createdDto.status,
          lateMinutes: createdDto.lateMinutes, anomalies: geoResult.anomalies
        },
        status: 'SUCCESS'
      });

      return createdDto;
    } catch (err) {
      if (uploadedPhoto && uploadedPhoto.fileId) {
        DriveStorageService.deleteFileQuietly(uploadedPhoto.fileId);
      }
      throw err;
    }
  }

  function checkOut(ctx, payload) {
    var emp = EmployeeRepository.findById(ctx.session.employeeId);
    if (!emp) throw ResponseUtil.createAppError('NOT_FOUND', 'Profil karyawan tidak ditemukan.');

    var idemKey = payload && payload.idempotencyKey ? 'idem_co_' + emp.id + '_' + String(payload.idempotencyKey) : null;
    if (idemKey) {
      var cachedResult = CacheUtil.getJson(idemKey);
      if (cachedResult) return cachedResult;
    }

    var now = DateUtil.now();
    var todayYmd = DateUtil.formatYmd(now, AppConfig.DEFAULTS.TIMEZONE);
    var yesterdayYmd = DateUtil.addDaysYmd(todayYmd, -1);
    var openRec = AttendanceRepository.findOpenCheckIn(emp.id, todayYmd, yesterdayYmd);
    if (!openRec) {
      var todayDone = AttendanceRepository.findByEmployeeAndDate(emp.id, todayYmd);
      if (todayDone && todayDone.checkout_time) {
        throw ResponseUtil.createAppError('CONFLICT', 'Anda sudah melakukan check-out untuk absensi hari ini.');
      }
      throw ResponseUtil.createAppError('NOT_FOUND', 'Belum ada catatan check-in aktif. Lakukan check-in terlebih dahulu.');
    }

    var targetOffice = OfficeRepository.findById(payload.officeId || openRec.office_id);
    var shift = ShiftRepository.findById(openRec.shift_id);
    var geoResult = GeoService.validateGeofence(ctx, {
      office: targetOffice,
      latitude: payload.latitude,
      longitude: payload.longitude,
      accuracyMeters: payload.accuracyMeters,
      clientTimestamp: payload.clientTimestamp
    });

    var selfieRequired = SettingRepository.getValue('SELFIE_REQUIRED_CHECKOUT', true);
    var uploadedPhoto = null;
    if (selfieRequired || payload.photoBase64) {
      uploadedPhoto = DriveStorageService.saveSelfie(emp.employee_code, 'CHECKOUT', openRec.id, payload.photoBase64, todayYmd);
    }

    try {
      var updatedDto = LockUtil.withScriptLock(function () {
        BaseRepository.resetMemo();
        if (idemKey) {
          var inLockCached = CacheUtil.getJson(idemKey);
          if (inLockCached) return inLockCached;
        }
        var current = AttendanceRepository.findById(openRec.id);
        if (!current || current.checkout_time) {
          throw ResponseUtil.createAppError('CONFLICT', 'Check-out sudah tercatat sebelumnya.');
        }

        var checkInDate = new Date(current.checkin_time);
        var rawWorkMin = Math.max(0, DateUtil.diffMinutes(now, checkInDate));
        var breakMin = shift ? Number(shift.break_duration_minutes || 0) : 0;
        var netWorkMin = rawWorkMin > breakMin + 60 ? rawWorkMin - breakMin : rawWorkMin;

        var earlyLeaveMinutes = 0;
        if (shift) {
          var isOvernight = shift.is_overnight === true || shift.is_overnight === 'TRUE' || shift.is_overnight === 'true';
          var endYmd = isOvernight ? DateUtil.addDaysYmd(current.attendance_date, 1) : current.attendance_date;
          var shiftEnd = DateUtil.parseLocalDateTime(endYmd, shift.end_time);
          var earlyDiff = DateUtil.diffMinutes(shiftEnd, now);
          var earlyTol = Number(shift.early_checkout_tolerance_minutes || 0);
          if (earlyDiff > earlyTol) earlyLeaveMinutes = earlyDiff;
        }

        var combinedAnomalies = [];
        if (current.anomaly_flags) combinedAnomalies.push(current.anomaly_flags);
        if (geoResult.anomalies.length) combinedAnomalies = combinedAnomalies.concat(geoResult.anomalies);

        var updated = AttendanceRepository.updateById(current.id, {
          checkout_time: DateUtil.formatIso(now, targetOffice.timezone),
          checkout_lat: geoResult.latitude,
          checkout_lng: geoResult.longitude,
          checkout_accuracy_m: geoResult.accuracyMeters,
          checkout_distance_m: geoResult.distanceMeters,
          checkout_photo_file_id: uploadedPhoto ? uploadedPhoto.fileId : '',
          early_leave_minutes: earlyLeaveMinutes,
          work_duration_minutes: netWorkMin,
          anomaly_flags: combinedAnomalies.join(',')
        }, { inLock: true });

        var maps = buildMaps_();
        var dto = toAttendanceDto_(updated, maps.offMap, maps.shMap);
        if (idemKey) CacheUtil.putJson(idemKey, dto, 600);
        return dto;
      });

      AuditService.record(ctx, {
        action: 'ATTENDANCE_CHECKOUT', entityType: 'Attendance', entityId: updatedDto.id,
        after: {
          distanceM: geoResult.distanceMeters, workDurationMinutes: updatedDto.workDurationMinutes,
          earlyLeaveMinutes: updatedDto.earlyLeaveMinutes, anomalies: geoResult.anomalies
        },
        status: 'SUCCESS'
      });

      return updatedDto;
    } catch (err) {
      if (uploadedPhoto && uploadedPhoto.fileId) {
        DriveStorageService.deleteFileQuietly(uploadedPhoto.fileId);
      }
      throw err;
    }
  }

  function getMyHistory(ctx, payload) {
    var p = payload || {};
    var maps = buildMaps_();
    var list = AttendanceRepository.findByEmployee(ctx.session.employeeId);
    if (p.startDate) list = list.filter(function (a) { return a.attendance_date >= p.startDate; });
    if (p.endDate) list = list.filter(function (a) { return a.attendance_date <= p.endDate; });
    if (p.status) list = list.filter(function (a) { return a.status === p.status; });

    list.sort(function (a, b) { return String(b.attendance_date).localeCompare(String(a.attendance_date)); });
    var paged = ResponseUtil.paginate(list, p.page, p.pageSize || 10);
    return {
      items: paged.items.map(function (a) { return toAttendanceDto_(a, maps.offMap, maps.shMap); }),
      pagination: paged.pagination
    };
  }

  function listAllAdmin(ctx, payload) {
    var p = payload || {};
    var maps = buildMaps_();
    var empMap = {};
    var deptMap = {};
    EmployeeRepository.findAll().forEach(function (e) { empMap[e.id] = e; });
    DepartmentRepository.findAll().forEach(function (d) { deptMap[d.id] = d; });

    var list = AttendanceRepository.findAll().map(function (a) {
      var dto = toAttendanceDto_(a, maps.offMap, maps.shMap);
      var emp = empMap[a.employee_id] || {};
      var dept = deptMap[emp.department_id] || {};
      dto.employeeName = emp.full_name || '-';
      dto.employeeCode = emp.employee_code || '-';
      dto.departmentId = emp.department_id || '';
      dto.departmentName = dept.name || '-';
      return dto;
    });

    if (p.startDate) list = list.filter(function (a) { return a.attendanceDate >= p.startDate; });
    if (p.endDate) list = list.filter(function (a) { return a.attendanceDate <= p.endDate; });
    if (p.status) list = list.filter(function (a) { return a.status === p.status; });
    if (p.departmentId) list = list.filter(function (a) { return a.departmentId === p.departmentId; });
    if (p.officeId) list = list.filter(function (a) { return a.officeId === p.officeId; });
    if (p.search) {
      var q = String(p.search).toLowerCase();
      list = list.filter(function (a) {
        return a.employeeName.toLowerCase().indexOf(q) !== -1 || a.employeeCode.toLowerCase().indexOf(q) !== -1;
      });
    }

    list.sort(function (a, b) { return String(b.attendanceDate).localeCompare(String(a.attendanceDate)); });
    var paged = ResponseUtil.paginate(list, p.page, p.pageSize || 10);
    return { items: paged.items, pagination: paged.pagination };
  }

  function upsertManualAdmin(ctx, payload) {
    var p = payload || {};
    if (!p.employeeId || !p.attendanceDate || !p.status || !p.notes) {
      throw ResponseUtil.createAppError('VALIDATION_ERROR', 'Karyawan, tanggal, status, dan catatan alasan wajib diisi.');
    }
    var emp = EmployeeRepository.findById(p.employeeId);
    if (!emp) throw ResponseUtil.createAppError('NOT_FOUND', 'Karyawan tidak ditemukan.');
    var officeId = p.officeId || emp.default_office_id;
    var shiftId = p.shiftId || emp.default_shift_id;
    var shift = ShiftRepository.findById(shiftId);

    return LockUtil.withScriptLock(function () {
      BaseRepository.resetMemo();
      var existing = AttendanceRepository.findByEmployeeAndDate(emp.id, p.attendanceDate);
      var durMin = 0;
      if (p.checkinTime && p.checkoutTime) {
        var raw = Math.max(0, DateUtil.diffMinutes(new Date(p.checkoutTime), new Date(p.checkinTime)));
        var brk = shift ? Number(shift.break_duration_minutes || 0) : 0;
        durMin = raw > brk + 60 ? raw - brk : raw;
      }

      var maps = buildMaps_();
      if (existing) {
        var before = Object.assign({}, existing);
        var updated = AttendanceRepository.updateById(existing.id, {
          office_id: officeId,
          shift_id: shiftId,
          checkin_time: p.checkinTime || existing.checkin_time,
          checkout_time: p.checkoutTime || existing.checkout_time,
          status: p.status,
          work_duration_minutes: durMin || existing.work_duration_minutes,
          notes: '[Manual Admin] ' + String(p.notes).trim()
        }, { inLock: true });
        AuditService.record(ctx, {
          action: 'ATTENDANCE_MANUAL_UPSERT', entityType: 'Attendance', entityId: updated.id,
          before: before, after: updated, status: 'SUCCESS'
        });
        return toAttendanceDto_(updated, maps.offMap, maps.shMap);
      }

      var created = AttendanceRepository.insert({
        id: UuidUtil.generate(),
        employee_id: emp.id,
        schedule_id: '',
        office_id: officeId,
        shift_id: shiftId,
        attendance_date: p.attendanceDate,
        checkin_time: p.checkinTime || '',
        checkin_lat: '', checkin_lng: '', checkin_accuracy_m: '', checkin_distance_m: '', checkin_photo_file_id: '',
        checkout_time: p.checkoutTime || '',
        checkout_lat: '', checkout_lng: '', checkout_accuracy_m: '', checkout_distance_m: '', checkout_photo_file_id: '',
        status: p.status,
        late_minutes: 0, early_leave_minutes: 0, work_duration_minutes: durMin,
        is_outside_radius: false, anomaly_flags: '', device_info: 'ADMIN_MANUAL',
        notes: '[Manual Admin] ' + String(p.notes).trim()
      }, { inLock: true });
      AuditService.record(ctx, {
        action: 'ATTENDANCE_MANUAL_UPSERT', entityType: 'Attendance', entityId: created.id,
        after: created, status: 'SUCCESS'
      });
      return toAttendanceDto_(created, maps.offMap, maps.shMap);
    });
  }

  return {
    getTodayStatus: getTodayStatus,
    checkIn: checkIn,
    checkOut: checkOut,
    getMyHistory: getMyHistory,
    listAllAdmin: listAllAdmin,
    upsertManualAdmin: upsertManualAdmin,
    toAttendanceDto: toAttendanceDto_
  };
})();
