/**
 * MasterServices — EmployeeService, OrganizationService, ShiftScheduleService, SettingService
 */
var EmployeeService = (function () {
  function enrich_(e, deptMap, offMap, shMap, userByEmpMap, roleMap) {
    var dept = deptMap[e.department_id] || {};
    var off = offMap[e.default_office_id] || {};
    var sh = shMap[e.default_shift_id] || {};
    var u = userByEmpMap[e.id];
    var r = u ? (roleMap[u.role_id] || {}) : {};
    return {
      id: e.id,
      employeeCode: e.employee_code,
      fullName: e.full_name,
      email: e.email,
      phone: e.phone || '',
      departmentId: e.department_id,
      departmentName: dept.name || '-',
      defaultOfficeId: e.default_office_id,
      officeName: off.name || '-',
      defaultShiftId: e.default_shift_id,
      shiftName: sh.name ? (sh.name + ' (' + sh.start_time + '–' + sh.end_time + ')') : '-',
      jobTitle: e.job_title,
      employmentStatus: e.employment_status,
      joinDate: e.join_date,
      username: u ? u.username : null,
      userStatus: u ? u.status : null,
      roleCode: r.code || null
    };
  }

  function list(ctx, payload) {
    var p = payload || {};
    var deptMap = {};
    var offMap = {};
    var shMap = {};
    var userByEmpMap = {};
    var roleMap = {};
    DepartmentRepository.findAll().forEach(function (d) { deptMap[d.id] = d; });
    OfficeRepository.findAll().forEach(function (o) { offMap[o.id] = o; });
    ShiftRepository.findAll().forEach(function (s) { shMap[s.id] = s; });
    UserRepository.findAll().forEach(function (u) { userByEmpMap[u.employee_id] = u; });
    RoleRepository.findAll().forEach(function (r) { roleMap[r.id] = r; });

    var list = EmployeeRepository.findAll().map(function (e) {
      return enrich_(e, deptMap, offMap, shMap, userByEmpMap, roleMap);
    });
    if (p.departmentId) list = list.filter(function (e) { return e.departmentId === p.departmentId; });
    if (p.employmentStatus) list = list.filter(function (e) { return e.employmentStatus === p.employmentStatus; });
    if (p.search) {
      var q = String(p.search).toLowerCase();
      list = list.filter(function (e) {
        return e.fullName.toLowerCase().indexOf(q) !== -1 ||
          e.employeeCode.toLowerCase().indexOf(q) !== -1 ||
          e.email.toLowerCase().indexOf(q) !== -1;
      });
    }
    var paged = ResponseUtil.paginate(list, p.page, p.pageSize || 10);
    return { items: paged.items, pagination: paged.pagination };
  }

  function save(ctx, payload) {
    var p = payload || {};
    if (!p.employeeCode || !p.fullName || !p.email) {
      throw ResponseUtil.createAppError('VALIDATION_ERROR', 'NIK, nama lengkap, dan email wajib diisi.');
    }
    var emailNorm = String(p.email).trim().toLowerCase();
    var codeNorm = String(p.employeeCode).trim();

    if (p.id) {
      var existing = EmployeeRepository.findById(p.id);
      if (!existing) throw ResponseUtil.createAppError('NOT_FOUND', 'Karyawan tidak ditemukan.');
      var dupEmail = EmployeeRepository.findByEmail(emailNorm);
      if (dupEmail && dupEmail.id !== p.id) throw ResponseUtil.createAppError('CONFLICT', 'Email sudah digunakan karyawan lain.');
      var updated = EmployeeRepository.updateById(p.id, {
        full_name: String(p.fullName).trim(),
        email: emailNorm,
        phone: String(p.phone || '').trim(),
        department_id: p.departmentId || existing.department_id,
        default_office_id: p.defaultOfficeId || existing.default_office_id,
        default_shift_id: p.defaultShiftId || existing.default_shift_id,
        job_title: String(p.jobTitle || existing.job_title).trim(),
        employment_status: p.employmentStatus || existing.employment_status,
        join_date: p.joinDate || existing.join_date
      });
      AuditService.record(ctx, { action: 'EMPLOYEE_UPDATED', entityType: 'Employees', entityId: p.id, before: existing, after: updated, status: 'SUCCESS' });
      return updated;
    }

    if (EmployeeRepository.findByCode(codeNorm) || EmployeeRepository.findByEmail(emailNorm)) {
      throw ResponseUtil.createAppError('CONFLICT', 'NIK atau Email karyawan sudah terdaftar.');
    }

    return LockUtil.withScriptLock(function () {
      var newEmp = EmployeeRepository.insert({
        id: UuidUtil.generate(),
        employee_code: codeNorm,
        full_name: String(p.fullName).trim(),
        email: emailNorm,
        phone: String(p.phone || '').trim(),
        department_id: p.departmentId,
        default_office_id: p.defaultOfficeId,
        default_shift_id: p.defaultShiftId,
        job_title: String(p.jobTitle || 'Staff').trim(),
        employment_status: p.employmentStatus || 'ACTIVE',
        join_date: p.joinDate || DateUtil.formatYmd(new Date())
      }, { inLock: true });

      var issuedTempPwd = null;
      if (p.createAccount) {
        var roleCode = p.roleCode === 'ADMIN' ? 'ADMIN' : 'EMPLOYEE';
        var role = RoleRepository.findByCode(roleCode);
        var tempPwd = String(p.initialPassword || ('Emp-' + UuidUtil.generate().substring(0, 8) + '!'));
        issuedTempPwd = tempPwd;
        var salt = CryptoUtil.generateSalt();
        var hash = CryptoUtil.hashPassword(tempPwd, salt);
        UserRepository.insert({
          id: UuidUtil.generate(),
          employee_id: newEmp.id,
          role_id: role.id,
          username: emailNorm,
          password_hash: hash,
          password_salt: salt,
          status: 'ACTIVE',
          failed_login_attempts: 0,
          locked_until: '',
          must_change_password: true,
          last_login_at: ''
        }, { inLock: true });
      }
      AuditService.record(ctx, { action: 'EMPLOYEE_CREATED', entityType: 'Employees', entityId: newEmp.id, after: { employeeCode: codeNorm }, status: 'SUCCESS' });
      return Object.assign({}, newEmp, { generatedTemporaryPassword: issuedTempPwd });
    });
  }

  return { list: list, save: save };
})();

var OrganizationService = (function () {
  function listDepartments() {
    var emps = EmployeeRepository.findAll();
    var empMap = {};
    emps.forEach(function (e) { empMap[e.id] = e; });
    return {
      items: DepartmentRepository.findAll().map(function (d) {
        return {
          id: d.id, code: d.code, name: d.name,
          headEmployeeId: d.head_employee_id || null,
          headName: (empMap[d.head_employee_id] || {}).full_name || '-',
          memberCount: emps.filter(function (e) { return e.department_id === d.id; }).length,
          description: d.description || '',
          isActive: d.is_active === true || d.is_active === 'TRUE' || d.is_active === 'true'
        };
      })
    };
  }

  function saveDepartment(ctx, p) {
    if (!p.code || !p.name) throw ResponseUtil.createAppError('VALIDATION_ERROR', 'Kode dan nama departemen wajib diisi.');
    var code = String(p.code).trim().toUpperCase();
    var patch = {
      code: code,
      name: String(p.name).trim(),
      head_employee_id: p.headEmployeeId || '',
      description: String(p.description || '').trim(),
      is_active: p.isActive !== false
    };
    var saved = p.id ? DepartmentRepository.updateById(p.id, patch) : DepartmentRepository.insert(Object.assign({ id: UuidUtil.generate() }, patch));
    AuditService.record(ctx, { action: p.id ? 'DEPARTMENT_UPDATED' : 'DEPARTMENT_CREATED', entityType: 'Departments', entityId: saved.id, after: patch, status: 'SUCCESS' });
    return saved;
  }

  function listOffices() {
    return {
      items: OfficeRepository.findAll().map(function (o) {
        return {
          id: o.id, code: o.code, name: o.name, address: o.address,
          latitude: Number(o.latitude), longitude: Number(o.longitude),
          radiusMeters: Number(o.radius_meters), timezone: o.timezone || 'Asia/Jakarta',
          isActive: o.is_active === true || o.is_active === 'TRUE' || o.is_active === 'true'
        };
      })
    };
  }

  function saveOffice(ctx, p) {
    var lat = Number(p.latitude);
    var lng = Number(p.longitude);
    var rad = Number(p.radiusMeters);
    if (!p.code || !p.name || !GeoUtil.isValidCoordinate(lat, lng) || isNaN(rad) || rad < 10 || rad > 5000) {
      throw ResponseUtil.createAppError('VALIDATION_ERROR', 'Kode, nama, koordinat valid, dan radius (10–5000m) wajib diisi.');
    }
    var patch = {
      code: String(p.code).trim().toUpperCase(),
      name: String(p.name).trim(),
      address: String(p.address || '').trim(),
      latitude: lat,
      longitude: lng,
      radius_meters: Math.round(rad),
      timezone: p.timezone || 'Asia/Jakarta',
      is_active: p.isActive !== false
    };
    var saved = p.id ? OfficeRepository.updateById(p.id, patch) : OfficeRepository.insert(Object.assign({ id: UuidUtil.generate() }, patch));
    AuditService.record(ctx, { action: p.id ? 'OFFICE_UPDATED' : 'OFFICE_CREATED', entityType: 'Offices', entityId: saved.id, after: patch, status: 'SUCCESS' });
    return saved;
  }

  function listHolidays() {
    return {
      items: HolidayRepository.findAll().map(function (h) {
        return {
          id: h.id, holidayDate: h.holiday_date, name: h.name, holidayType: h.holiday_type,
          appliesToAllOffices: h.applies_to_all_offices === true || h.applies_to_all_offices === 'TRUE' || h.applies_to_all_offices === 'true',
          officeId: h.office_id || null, description: h.description || ''
        };
      })
    };
  }

  function saveHoliday(ctx, p) {
    if (!p.holidayDate || !p.name) throw ResponseUtil.createAppError('VALIDATION_ERROR', 'Tanggal dan nama hari libur wajib diisi.');
    var patch = {
      holiday_date: p.holidayDate,
      name: String(p.name).trim(),
      holiday_type: p.holidayType === 'COMPANY' ? 'COMPANY' : 'NATIONAL',
      applies_to_all_offices: p.appliesToAllOffices !== false,
      office_id: p.appliesToAllOffices === false ? (p.officeId || '') : '',
      description: String(p.description || '').trim()
    };
    var saved = p.id ? HolidayRepository.updateById(p.id, patch) : HolidayRepository.insert(Object.assign({ id: UuidUtil.generate() }, patch));
    AuditService.record(ctx, { action: 'HOLIDAY_SAVED', entityType: 'Holidays', entityId: saved.id, after: patch, status: 'SUCCESS' });
    return saved;
  }

  function deleteHoliday(ctx, p) {
    var deleted = HolidayRepository.deleteById(p.id);
    AuditService.record(ctx, { action: 'HOLIDAY_DELETED', entityType: 'Holidays', entityId: p.id, status: 'SUCCESS' });
    return { deleted: deleted };
  }

  return {
    listDepartments: listDepartments,
    saveDepartment: saveDepartment,
    listOffices: listOffices,
    saveOffice: saveOffice,
    listHolidays: listHolidays,
    saveHoliday: saveHoliday,
    deleteHoliday: deleteHoliday
  };
})();

var ShiftScheduleService = (function () {
  function listShifts() {
    return {
      items: ShiftRepository.findAll().map(function (s) {
        return {
          id: s.id, code: s.code, name: s.name, startTime: s.start_time, endTime: s.end_time,
          isOvernight: s.is_overnight === true || s.is_overnight === 'TRUE' || s.is_overnight === 'true',
          gracePeriodMinutes: Number(s.grace_period_minutes || 0),
          earlyCheckoutToleranceMinutes: Number(s.early_checkout_tolerance_minutes || 0),
          breakDurationMinutes: Number(s.break_duration_minutes || 0),
          isActive: s.is_active === true || s.is_active === 'TRUE' || s.is_active === 'true'
        };
      })
    };
  }

  function saveShift(ctx, p) {
    if (!p.code || !p.name || !p.startTime || !p.endTime) {
      throw ResponseUtil.createAppError('VALIDATION_ERROR', 'Kode, nama, jam masuk, dan jam pulang wajib diisi.');
    }
    var patch = {
      code: String(p.code).trim().toUpperCase(),
      name: String(p.name).trim(),
      start_time: p.startTime,
      end_time: p.endTime,
      is_overnight: p.endTime < p.startTime,
      grace_period_minutes: Number(p.gracePeriodMinutes || 0),
      early_checkout_tolerance_minutes: Number(p.earlyCheckoutToleranceMinutes || 0),
      break_duration_minutes: Number(p.breakDurationMinutes || 60),
      is_active: p.isActive !== false
    };
    var saved = p.id ? ShiftRepository.updateById(p.id, patch) : ShiftRepository.insert(Object.assign({ id: UuidUtil.generate() }, patch));
    AuditService.record(ctx, { action: p.id ? 'SHIFT_UPDATED' : 'SHIFT_CREATED', entityType: 'Shifts', entityId: saved.id, after: patch, status: 'SUCCESS' });
    return saved;
  }

  function getMySchedule(ctx) {
    var emp = EmployeeRepository.findById(ctx.session.employeeId);
    if (!emp) throw ResponseUtil.createAppError('NOT_FOUND', 'Profil karyawan tidak ditemukan.');
    var todayYmd = DateUtil.formatYmd(new Date());
    var endYmd = DateUtil.addDaysYmd(todayYmd, 13);
    var mySchedules = ScheduleRepository.findByEmployeeRange(emp.id, todayYmd, endYmd);
    var schedByDate = {};
    mySchedules.forEach(function (s) { schedByDate[s.work_date] = s; });

    var items = [];
    for (var i = 0; i < 14; i++) {
      var d = DateUtil.addDaysYmd(todayYmd, i);
      var sc = schedByDate[d];
      var officeId = sc ? sc.office_id : emp.default_office_id;
      var shiftId = sc ? sc.shift_id : emp.default_shift_id;
      var hol = HolidayRepository.findByDateAndOffice(d, officeId);
      var dow = DateUtil.getDayOfWeek(d);
      var isWeekend = dow === 0 || dow === 6;
      var sh = ShiftRepository.findById(shiftId);
      var off = OfficeRepository.findById(officeId);
      var isDayOff = Boolean(hol || (sc && (sc.is_day_off === true || sc.is_day_off === 'TRUE')) || (!sc && isWeekend));

      items.push({
        date: d,
        isDayOff: isDayOff,
        holidayName: hol ? hol.name : null,
        scheduleType: sc ? sc.schedule_type : (isWeekend ? 'DAY_OFF' : 'REGULAR'),
        shiftName: sh ? (sh.name + ' (' + sh.start_time + '–' + sh.end_time + ')') : '-',
        officeName: off ? off.name : '-',
        notes: sc ? (sc.notes || '') : ''
      });
    }
    return { items: items };
  }

  function listSchedulesAdmin() {
    var empMap = {};
    var shMap = {};
    var offMap = {};
    EmployeeRepository.findAll().forEach(function (e) { empMap[e.id] = e; });
    ShiftRepository.findAll().forEach(function (s) { shMap[s.id] = s; });
    OfficeRepository.findAll().forEach(function (o) { offMap[o.id] = o; });

    var items = ScheduleRepository.findAll().map(function (s) {
      var emp = empMap[s.employee_id] || {};
      var sh = shMap[s.shift_id] || {};
      var off = offMap[s.office_id] || {};
      return {
        id: s.id,
        employeeId: s.employee_id,
        employeeName: emp.full_name || '-',
        employeeCode: emp.employee_code || '-',
        shiftId: s.shift_id,
        shiftName: sh.name ? (sh.name + ' (' + sh.start_time + '–' + sh.end_time + ')') : '-',
        officeId: s.office_id,
        officeName: off.name || '-',
        workDate: s.work_date,
        scheduleType: s.schedule_type,
        isDayOff: s.is_day_off === true || s.is_day_off === 'TRUE',
        notes: s.notes || ''
      };
    }).sort(function (a, b) { return String(a.workDate).localeCompare(String(b.workDate)); });

    return { items: items, holidays: OrganizationService.listHolidays().items };
  }

  function bulkAssign(ctx, p) {
    var empIds = p.employeeIds || [];
    if (!empIds.length || !p.startDate || !p.endDate || !p.shiftId || !p.officeId) {
      throw ResponseUtil.createAppError('VALIDATION_ERROR', 'Pilih karyawan, rentang tanggal, shift, dan kantor.');
    }
    return LockUtil.withScriptLock(function () {
      BaseRepository.resetMemo();
      var toInsert = [];
      var cur = p.startDate;
      var updatedCount = 0;
      while (cur <= p.endDate) {
        empIds.forEach(function (eid) {
          var existing = ScheduleRepository.findByEmployeeAndDate(eid, cur);
          var rowData = {
            employee_id: eid,
            shift_id: p.shiftId,
            office_id: p.officeId,
            work_date: cur,
            schedule_type: p.scheduleType || 'REGULAR',
            is_day_off: Boolean(p.isDayOff),
            notes: String(p.notes || ''),
            created_by: ctx.session.userId
          };
          if (existing) {
            ScheduleRepository.updateById(existing.id, rowData, { inLock: true });
            updatedCount++;
          } else {
            toInsert.push(Object.assign({ id: UuidUtil.generate() }, rowData));
          }
        });
        cur = DateUtil.addDaysYmd(cur, 1);
      }
      if (toInsert.length) ScheduleRepository.insertBatch(toInsert, { inLock: true });
      var total = toInsert.length + updatedCount;
      AuditService.record(ctx, { action: 'SCHEDULE_BULK_ASSIGN', entityType: 'Schedules', after: { count: total }, status: 'SUCCESS' });
      return { assignedCount: total };
    });
  }

  return {
    listShifts: listShifts,
    saveShift: saveShift,
    getMySchedule: getMySchedule,
    listSchedulesAdmin: listSchedulesAdmin,
    bulkAssign: bulkAssign
  };
})();

var SettingService = (function () {
  function list() {
    return {
      items: SettingRepository.findAll().map(function (s) {
        return {
          id: s.id, key: s.key, value: String(s.value), valueType: s.value_type,
          category: s.category, description: s.description
        };
      })
    };
  }

  function updateBulk(ctx, p) {
    var pairs = p.settings || [];
    LockUtil.withScriptLock(function () {
      BaseRepository.resetMemo();
      pairs.forEach(function (pair) {
        var row = SettingRepository.findByKey(pair.key);
        if (row) {
          SettingRepository.updateById(row.id, {
            value: String(pair.value),
            updated_by: ctx.session.userId
          }, { inLock: true });
        }
      });
    });
    AuditService.record(ctx, { action: 'SETTINGS_UPDATED', entityType: 'Settings', after: { count: pairs.length }, status: 'SUCCESS' });
    return { updated: true };
  }

  function listAuditLogs(ctx, payload) {
    var p = payload || {};
    var userMap = {};
    UserRepository.findAll(true).forEach(function (u) { userMap[u.id] = u; });

    var list = AuditLogRepository.findAll().map(function (l) {
      var u = userMap[l.actor_user_id];
      return {
        id: l.id,
        timestamp: l.timestamp,
        actorUserId: l.actor_user_id || null,
        actorUsername: u ? u.username : 'Anonim/Sistem',
        actorRole: l.actor_role,
        action: l.action,
        entityType: l.entity_type,
        entityId: l.entity_id,
        beforeJson: l.before_json || null,
        afterJson: l.after_json || null,
        status: l.status,
        clientMeta: l.client_meta || '-'
      };
    });

    if (p.status) list = list.filter(function (l) { return l.status === p.status; });
    if (p.search) {
      var q = String(p.search).toLowerCase();
      list = list.filter(function (l) {
        return l.action.toLowerCase().indexOf(q) !== -1 ||
          l.actorUsername.toLowerCase().indexOf(q) !== -1 ||
          String(l.entityType || '').toLowerCase().indexOf(q) !== -1;
      });
    }
    list.sort(function (a, b) { return String(b.timestamp).localeCompare(String(a.timestamp)); });
    var paged = ResponseUtil.paginate(list, p.page, p.pageSize || 12);
    return { items: paged.items, pagination: paged.pagination };
  }

  return {
    list: list,
    updateBulk: updateBulk,
    listAuditLogs: listAuditLogs
  };
})();
