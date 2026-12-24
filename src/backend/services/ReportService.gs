/**
 * ReportService — Dashboard Admin KPI, Grafik Tren, Laporan Harian/Mingguan/Bulanan, Ekspor CSV & PDF
 */
var ReportService = (function () {
  function getDashboardSummary(ctx, payload) {
    var days = Math.min(30, Math.max(7, Number((payload && payload.days) || 7)));
    var todayYmd = DateUtil.formatYmd(new Date());
    var activeEmps = EmployeeRepository.findWhere(function (e) {
      return e.employment_status === 'ACTIVE' || e.employment_status === 'PROBATION';
    });
    var allAtt = AttendanceRepository.findAll();
    var todayRecords = allAtt.filter(function (a) { return a.attendance_date === todayYmd; });

    var onTimeToday = todayRecords.filter(function (a) { return a.status === 'PRESENT' || a.status === 'CORRECTED'; }).length;
    var lateToday = todayRecords.filter(function (a) { return a.status === 'LATE'; }).length;
    var onLeaveToday = todayRecords.filter(function (a) { return a.status === 'ON_LEAVE'; }).length;
    var absentToday = Math.max(0, activeEmps.length - (onTimeToday + lateToday + onLeaveToday));

    var trend = [];
    for (var i = days - 1; i >= 0; i--) {
      var d = DateUtil.addDaysYmd(todayYmd, -i);
      var dayRecs = allAtt.filter(function (a) { return a.attendance_date === d; });
      var p = dayRecs.filter(function (a) { return a.status === 'PRESENT' || a.status === 'CORRECTED'; }).length;
      var l = dayRecs.filter(function (a) { return a.status === 'LATE'; }).length;
      var ab = Math.max(0, activeEmps.length - p - l);
      trend.push({ date: d, label: d.slice(5), present: p, late: l, absent: ab });
    }

    var empMap = {};
    var offMap = {};
    EmployeeRepository.findAll().forEach(function (e) { empMap[e.id] = e; });
    OfficeRepository.findAll().forEach(function (o) { offMap[o.id] = o; });

    var recentActivities = allAtt
      .filter(function (a) { return Boolean(a.checkin_time); })
      .sort(function (a, b) { return String(b.checkin_time).localeCompare(String(a.checkin_time)); })
      .slice(0, 6)
      .map(function (a) {
        var emp = empMap[a.employee_id] || {};
        var off = offMap[a.office_id] || {};
        return {
          id: a.id,
          employeeName: emp.full_name || '-',
          employeeCode: emp.employee_code || '-',
          officeName: off.name || '-',
          attendanceDate: a.attendance_date,
          checkinTime: a.checkin_time,
          checkoutTime: a.checkout_time || null,
          distanceM: a.checkin_distance_m !== '' ? Number(a.checkin_distance_m) : null,
          status: a.status,
          checkinPhotoFileId: a.checkin_photo_file_id || null
        };
      });

    return {
      kpis: {
        totalEmployees: activeEmps.length,
        presentToday: onTimeToday + lateToday,
        onTimeToday: onTimeToday,
        lateToday: lateToday,
        absentOrNotCheckedIn: absentToday,
        onLeaveToday: onLeaveToday,
        pendingLeaves: LeaveRequestRepository.findWhere(function (l) { return l.status === 'PENDING'; }).length,
        pendingCorrections: AttendanceCorrectionRepository.findWhere(function (c) { return c.status === 'PENDING'; }).length
      },
      trend: trend,
      recentActivities: recentActivities
    };
  }

  function resolvePeriodBounds_(p) {
    var todayYmd = DateUtil.formatYmd(DateUtil.now());
    var periodType = p.periodType || 'MONTHLY';
    var startDate = p.startDate;
    var endDate = p.endDate;

    if (periodType === 'DAILY') {
      var target = p.date || startDate || todayYmd;
      return { periodType: 'DAILY', startDate: target, endDate: target, label: target };
    }
    if (periodType === 'WEEKLY') {
      var endW = endDate || todayYmd;
      var startW = startDate || DateUtil.addDaysYmd(endW, -6);
      return { periodType: 'WEEKLY', startDate: startW, endDate: endW, label: startW + ' s/d ' + endW };
    }
    if (periodType === 'CUSTOM' && startDate && endDate) {
      return { periodType: 'CUSTOM', startDate: startDate, endDate: endDate, label: startDate + ' s/d ' + endDate };
    }

    var now = new Date();
    var year = String(p.year || now.getFullYear());
    var month = String(p.month || String(now.getMonth() + 1)).padStart(2, '0');
    var lastDay = new Date(Date.UTC(Number(year), Number(month), 0)).getUTCDate();
    var sYmd = year + '-' + month + '-01';
    var eYmd = year + '-' + month + '-' + String(lastDay).padStart(2, '0');
    return { periodType: 'MONTHLY', startDate: sYmd, endDate: eYmd, label: month + '/' + year };
  }

  function countWorkDaysInRange_(startYmd, endYmd, officeId) {
    var total = 0;
    var cur = startYmd;
    while (cur <= endYmd) {
      var dow = DateUtil.getDayOfWeek(cur);
      var hol = HolidayRepository.findByDateAndOffice(cur, officeId);
      if (dow !== 0 && dow !== 6 && !hol) total++;
      cur = DateUtil.addDaysYmd(cur, 1);
    }
    return total;
  }

  function buildSummaryReport_(p) {
    var bounds = resolvePeriodBounds_(p || {});
    var deptMap = {};
    var offMap = {};
    DepartmentRepository.findAll().forEach(function (d) { deptMap[d.id] = d; });
    OfficeRepository.findAll().forEach(function (o) { offMap[o.id] = o; });

    var emps = EmployeeRepository.findAll();
    if (p.departmentId) emps = emps.filter(function (e) { return e.department_id === p.departmentId; });
    if (p.officeId) emps = emps.filter(function (e) { return e.default_office_id === p.officeId; });
    if (p.search) {
      var q = String(p.search).toLowerCase();
      emps = emps.filter(function (e) {
        return String(e.full_name || '').toLowerCase().indexOf(q) !== -1 ||
          String(e.employee_code || '').toLowerCase().indexOf(q) !== -1;
      });
    }

    var rangeAtts = AttendanceRepository.findWhere(function (a) {
      return a.attendance_date >= bounds.startDate && a.attendance_date <= bounds.endDate;
    });
    if (p.status) {
      rangeAtts = rangeAtts.filter(function (a) { return a.status === p.status; });
    }

    var approvedLeaves = LeaveRequestRepository.findWhere(function (l) {
      return l.status === 'APPROVED' && !(l.end_date < bounds.startDate || l.start_date > bounds.endDate);
    });

    var analyticsTotals = {
      totalEmployees: emps.length,
      totalPresent: 0,
      totalLate: 0,
      totalAbsent: 0,
      totalPermit: 0,
      totalSick: 0,
      totalAnnualLeave: 0,
      totalWorkMinutes: 0
    };

    var items = emps.map(function (e) {
      var empAtts = rangeAtts.filter(function (a) { return a.employee_id === e.id; });
      var workDays = countWorkDaysInRange_(bounds.startDate, bounds.endDate, e.default_office_id);
      var onTimeDays = empAtts.filter(function (a) { return a.status === 'PRESENT' || a.status === 'CORRECTED'; }).length;
      var lateDays = empAtts.filter(function (a) { return a.status === 'LATE'; }).length;
      var onLeaveDays = empAtts.filter(function (a) { return a.status === 'ON_LEAVE'; }).length;
      var lateMinutes = empAtts.reduce(function (s, a) { return s + Number(a.late_minutes || 0); }, 0);
      var workMin = empAtts.reduce(function (s, a) { return s + Number(a.work_duration_minutes || 0); }, 0);

      // Rincian izin, sakit, cuti dari LeaveRequests disetujui pada rentang
      var empLeaves = approvedLeaves.filter(function (l) { return l.employee_id === e.id; });
      var permitDays = empLeaves.filter(function (l) { return l.leave_type === 'PERMIT' || l.leave_type === 'UNPAID'; }).reduce(function (s, l) { return s + Number(l.total_days || 0); }, 0);
      var sickDays = empLeaves.filter(function (l) { return l.leave_type === 'SICK'; }).reduce(function (s, l) { return s + Number(l.total_days || 0); }, 0);
      var annualLeaveDays = empLeaves.filter(function (l) { return l.leave_type === 'ANNUAL_LEAVE'; }).reduce(function (s, l) { return s + Number(l.total_days || 0); }, 0);

      var effectiveLeave = Math.max(onLeaveDays, permitDays + sickDays + annualLeaveDays);
      var absentDays = Math.max(0, workDays - (onTimeDays + lateDays + effectiveLeave));

      analyticsTotals.totalPresent += (onTimeDays + lateDays);
      analyticsTotals.totalLate += lateDays;
      analyticsTotals.totalAbsent += absentDays;
      analyticsTotals.totalPermit += permitDays;
      analyticsTotals.totalSick += sickDays;
      analyticsTotals.totalAnnualLeave += annualLeaveDays;
      analyticsTotals.totalWorkMinutes += workMin;

      return {
        employeeId: e.id,
        employeeCode: e.employee_code,
        fullName: e.full_name,
        departmentName: (deptMap[e.department_id] || {}).name || '-',
        officeName: (offMap[e.default_office_id] || {}).name || '-',
        workDays: workDays,
        presentDays: onTimeDays + lateDays,
        onTimeDays: onTimeDays,
        lateDays: lateDays,
        lateMinutes: lateMinutes,
        permitDays: permitDays,
        sickDays: sickDays,
        annualLeaveDays: annualLeaveDays,
        onLeaveDays: effectiveLeave,
        absentDays: absentDays,
        totalWorkMinutes: workMin,
        totalWorkHours: (workMin / 60).toFixed(1)
      };
    });

    if (p.status) {
      items = items.filter(function (r) {
        if (p.status === 'LATE') return r.lateDays > 0;
        if (p.status === 'ON_LEAVE') return r.onLeaveDays > 0;
        if (p.status === 'ABSENT') return r.absentDays > 0;
        return r.presentDays > 0;
      });
    }

    return {
      items: items,
      bounds: bounds,
      analytics: analyticsTotals,
      companyName: SettingRepository.getValue('COMPANY_NAME', 'Perusahaan')
    };
  }

  function getMonthlySummary(ctx, payload) {
    return buildSummaryReport_(payload || {});
  }

  function sanitizeCsvCell_(val) {
    var s = String(val === null || val === undefined ? '' : val);
    var safe = /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
    return '"' + safe.replace(/"/g, '""') + '"';
  }

  function exportCsv(ctx, payload) {
    var rep = buildSummaryReport_(payload || {});
    var headers = ['NIK', 'Nama Lengkap', 'Departemen', 'Kantor', 'Hari Kerja', 'Total Hadir', 'Tepat Waktu', 'Terlambat (x)', 'Menit Telat', 'Izin', 'Sakit', 'Cuti', 'Alpha', 'Total Jam Kerja'];
    var lines = [headers.map(sanitizeCsvCell_).join(',')];
    rep.items.forEach(function (r) {
      lines.push([
        r.employeeCode, r.fullName, r.departmentName, r.officeName,
        r.workDays, r.presentDays, r.onTimeDays, r.lateDays, r.lateMinutes,
        r.permitDays, r.sickDays, r.annualLeaveDays, r.absentDays, r.totalWorkHours
      ].map(sanitizeCsvCell_).join(','));
    });

    AuditService.record(ctx, {
      action: 'REPORT_EXPORT_CSV', entityType: 'Reports',
      after: { period: rep.bounds.label, rowCount: rep.items.length }, status: 'SUCCESS'
    });

    return {
      fileName: 'laporan-kehadiran-' + rep.bounds.startDate + '_' + rep.bounds.endDate + '.csv',
      mimeType: 'text/csv;charset=utf-8',
      csvContent: '\uFEFF' + lines.join('\n')
    };
  }

  function exportPdf(ctx, payload) {
    var rep = buildSummaryReport_(payload || {});
    var tpl = HtmlService.createTemplateFromFile('templates/attendance-report-print');
    tpl.companyName = rep.companyName;
    tpl.period = rep.bounds.label;
    tpl.items = rep.items;
    tpl.analytics = rep.analytics;
    var htmlOutput = tpl.evaluate();
    var pdfBlob = htmlOutput.getAs('application/pdf');
    var base64 = Utilities.base64Encode(pdfBlob.getBytes());

    AuditService.record(ctx, {
      action: 'REPORT_EXPORT_PDF', entityType: 'Reports',
      after: { period: rep.bounds.label, rowCount: rep.items.length }, status: 'SUCCESS'
    });

    return {
      fileName: 'laporan-kehadiran-' + rep.bounds.startDate + '_' + rep.bounds.endDate + '.pdf',
      mimeType: 'application/pdf',
      base64: base64
    };
  }

  return {
    getDashboardSummary: getDashboardSummary,
    getMonthlySummary: getMonthlySummary,
    exportCsv: exportCsv,
    exportPdf: exportPdf
  };
})();
