const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { createGasContext } = require('../mocks/gasRuntime');

const VALID_JPEG = 'data:image/jpeg;base64,' + Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]).toString('base64');

describe('Keamanan Lanjutan, Multi-Office, Ekspor PDF/CSV, Backup/Retensi & Skala 150 Karyawan', () => {
  it('Multi-Office: menolak check-in di kantor berbeda jika ALLOW_ANY_ACTIVE_OFFICE_CHECKIN = false, dan mengizinkan setelah diubah true', () => {
    const gas = createGasContext();
    gas.setupDatabaseAndSeed();

    const adm = gas.apiDispatch({
      action: 'auth.login',
      payload: { username: 'admin@perusahaan.co.id', password: 'AdminTestPassword123!' }
    });
    const adminToken = adm.data.token;
    const deptId = gas.apiDispatch({ action: 'admin.departments.list', token: adminToken }).data.items[0].id;
    const hqId = gas.apiDispatch({ action: 'admin.offices.list', token: adminToken }).data.items[0].id;
    const shiftId = gas.apiDispatch({ action: 'admin.shifts.list', token: adminToken }).data.items[0].id;

    // Buat kantor cabang ke-2
    const bdg = gas.apiDispatch({
      action: 'admin.offices.save',
      token: adminToken,
      payload: { code: 'BR-BDG', name: 'Cabang Bandung', address: 'Jl. Asia Afrika', latitude: -6.9218, longitude: 107.6071, radiusMeters: 150 }
    });
    const bdgId = bdg.data.id;

    // Karyawan ditugaskan di HQ
    gas.apiDispatch({
      action: 'admin.employees.save',
      token: adminToken,
      payload: {
        employeeCode: 'EMP-010', fullName: 'Andi Wijaya', email: 'andi@perusahaan.co.id',
        departmentId: deptId, defaultOfficeId: hqId, defaultShiftId: shiftId,
        createAccount: true, initialPassword: 'AndiPassword123!'
      }
    });
    const empToken = gas.apiDispatch({
      action: 'auth.login',
      payload: { username: 'andi@perusahaan.co.id', password: 'AndiPassword123!' }
    }).data.token;

    // Coba check-in di Bandung padahal ditugaskan di HQ -> DITOLAK FORBIDDEN
    const blocked = gas.apiDispatch({
      action: 'attendance.checkIn',
      token: empToken,
      payload: { officeId: bdgId, latitude: -6.9218, longitude: 107.6071, accuracyMeters: 15, photoBase64: VALID_JPEG }
    });
    assert.equal(blocked.success, false);
    assert.equal(blocked.error.code, 'FORBIDDEN');

    // Aktifkan ALLOW_ANY_ACTIVE_OFFICE_CHECKIN = true
    gas.apiDispatch({
      action: 'admin.settings.updateBulk',
      token: adminToken,
      payload: { settings: [{ key: 'ALLOW_ANY_ACTIVE_OFFICE_CHECKIN', value: 'true' }] }
    });
    const allowed = gas.apiDispatch({
      action: 'attendance.checkIn',
      token: empToken,
      payload: { officeId: bdgId, latitude: -6.9218, longitude: 107.6071, accuracyMeters: 15, photoBase64: VALID_JPEG }
    });
    assert.equal(allowed.success, true);
  });

  it('Mencegah Admin menyetujui izin miliknya sendiri jika ada Admin lain yang aktif & memvalidasi CSV/PDF export', () => {
    const gas = createGasContext();
    gas.setupDatabaseAndSeed();
    const adminToken1 = gas.apiDispatch({
      action: 'auth.login',
      payload: { username: 'admin@perusahaan.co.id', password: 'AdminTestPassword123!' }
    }).data.token;

    const deptId = gas.apiDispatch({ action: 'admin.departments.list', token: adminToken1 }).data.items[0].id;
    const hqId = gas.apiDispatch({ action: 'admin.offices.list', token: adminToken1 }).data.items[0].id;
    const shiftId = gas.apiDispatch({ action: 'admin.shifts.list', token: adminToken1 }).data.items[0].id;

    // Buat Admin ke-2 dengan nama mengandung formula CSV berbahaya untuk uji sanitasi CSV
    gas.apiDispatch({
      action: 'admin.employees.save',
      token: adminToken1,
      payload: {
        employeeCode: 'EMP-002', fullName: '=CMD("calc")', email: 'admin2@perusahaan.co.id',
        departmentId: deptId, defaultOfficeId: hqId, defaultShiftId: shiftId,
        createAccount: true, roleCode: 'ADMIN', initialPassword: 'Admin2Password123!'
      }
    });

    const lv = gas.apiDispatch({
      action: 'leave.create',
      token: adminToken1,
      payload: { leaveType: 'PERMIT', startDate: '2027-03-10', endDate: '2027-03-10', reason: 'Keperluan keluarga mendesak' }
    });
    assert.equal(lv.success, true);

    // Admin 1 mencoba approve izin miliknya sendiri -> ditolak FORBIDDEN karena Admin 2 aktif
    const selfRev = gas.apiDispatch({
      action: 'admin.leave.review',
      token: adminToken1,
      payload: { leaveId: lv.data.id, decision: 'APPROVED' }
    });
    assert.equal(selfRev.success, false);
    assert.equal(selfRev.error.code, 'FORBIDDEN');

    // Ekspor CSV (harus mem-prefix '=' agar aman dari formula injection) & Ekspor PDF
    const csvRes = gas.apiDispatch({ action: 'admin.reports.exportCsv', token: adminToken1, payload: { periodType: 'MONTHLY' } });
    assert.equal(csvRes.success, true);
    assert.ok(csvRes.data.csvContent.includes("\"'=CMD"));

    const pdfRes = gas.apiDispatch({ action: 'admin.reports.exportPdf', token: adminToken1, payload: { periodType: 'WEEKLY' } });
    assert.equal(pdfRes.success, true);
    assert.equal(pdfRes.data.mimeType, 'application/pdf');
    assert.ok(pdfRes.data.base64.length > 10);
  });

  it('Skala 150 Karyawan: Batch Seeding, 150 Check-In/Out, Laporan, Backup & Retensi Arsip', () => {
    const gas = createGasContext();
    gas.setupDatabaseAndSeed();
    const adminToken = gas.apiDispatch({
      action: 'auth.login',
      payload: { username: 'admin@perusahaan.co.id', password: 'AdminTestPassword123!' }
    }).data.token;

    const deptId = gas.apiDispatch({ action: 'admin.departments.list', token: adminToken }).data.items[0].id;
    const hqId = gas.apiDispatch({ action: 'admin.offices.list', token: adminToken }).data.items[0].id;
    const shiftId = gas.apiDispatch({ action: 'admin.shifts.list', token: adminToken }).data.items[0].id;
    const empRoleId = gas.RoleRepository.findByCode('EMPLOYEE').id;

    // Batch insert 150 karyawan & akun untuk menyimulasikan skala perusahaan 50–200 karyawan
    const emps = [];
    const users = [];
    const fixedSalt = '0123456789abcdef0123456789abcdef';
    const fixedHash = gas.CryptoUtil.hashPassword('BatchPass123!', fixedSalt);

    for (let i = 1; i <= 150; i++) {
      const eid = gas.UuidUtil.generate();
      const email = `staff${i}@perusahaan.co.id`;
      emps.push({
        id: eid, employee_code: `EMP-${String(i + 100)}`, full_name: `Karyawan ${i}`,
        email, phone: '', department_id: deptId, default_office_id: hqId, default_shift_id: shiftId,
        job_title: 'Staff', employment_status: 'ACTIVE', join_date: '2025-01-01'
      });
      users.push({
        id: gas.UuidUtil.generate(), employee_id: eid, role_id: empRoleId,
        username: email, password_hash: fixedHash, password_salt: fixedSalt,
        status: 'ACTIVE', failed_login_attempts: 0, locked_until: '', must_change_password: false, last_login_at: ''
      });
    }
    gas.EmployeeRepository.insertBatch(emps);
    gas.UserRepository.insertBatch(users);

    // Simulasikan 50 karyawan login & check-in berurutan
    const t0 = Date.now();
    for (let i = 1; i <= 50; i++) {
      const tok = gas.apiDispatch({
        action: 'auth.login',
        payload: { username: `staff${i}@perusahaan.co.id`, password: 'BatchPass123!' }
      }).data.token;
      const ci = gas.apiDispatch({
        action: 'attendance.checkIn',
        token: tok,
        payload: { officeId: hqId, latitude: -6.2246, longitude: 106.8097, accuracyMeters: 15, photoBase64: VALID_JPEG }
      });
      assert.equal(ci.success, true);
    }
    const elapsedMs = Date.now() - t0;

    // Verifikasi Dashboard & Laporan across 151 karyawan aktif
    const dash = gas.apiDispatch({ action: 'admin.dashboard.summary', token: adminToken });
    assert.equal(dash.success, true);
    assert.equal(dash.data.kpis.totalEmployees, 151);
    assert.equal(dash.data.kpis.presentToday, 50);

    const rep = gas.apiDispatch({ action: 'admin.reports.monthlySummary', token: adminToken, payload: { periodType: 'DAILY' } });
    assert.equal(rep.success, true);
    assert.equal(rep.data.items.length, 151);
    assert.ok(elapsedMs < 15000, `50 login+checkin selesai dalam ${elapsedMs}ms`);

    // Uji Backup & Retensi Arsip + Monitoring Kuota
    const oldDate = '2024-01-10';
    gas.AttendanceRepository.insert({
      id: gas.UuidUtil.generate(), employee_id: emps[0].id, schedule_id: '', office_id: hqId, shift_id: shiftId,
      attendance_date: oldDate, checkin_time: `${oldDate}T08:00:00+07:00`, status: 'PRESENT',
      late_minutes: 0, early_leave_minutes: 0, work_duration_minutes: 480, is_outside_radius: false
    });

    const bkp = gas.apiDispatch({ action: 'admin.system.runBackup', token: adminToken });
    assert.equal(bkp.success, true);
    assert.ok(bkp.data.backupFileId);

    const arch = gas.apiDispatch({ action: 'admin.system.runArchive', token: adminToken });
    assert.equal(arch.success, true);
    assert.equal(arch.data.archivedAttendanceRows, 1);

    const health = gas.apiDispatch({ action: 'admin.system.health', token: adminToken });
    assert.equal(health.success, true);
    assert.equal(health.data.status, 'HEALTHY');
    assert.ok(health.data.lastBackupAt);
  });

  it('Backup & Restore Recovery, Manual Attendance Upsert, Lock Contention & Rollback Foto Drive', () => {
    const gas = createGasContext();
    gas.setupDatabaseAndSeed();
    const adminToken = gas.apiDispatch({
      action: 'auth.login',
      payload: { username: 'admin@perusahaan.co.id', password: 'AdminTestPassword123!' }
    }).data.token;

    const deptId = gas.apiDispatch({ action: 'admin.departments.list', token: adminToken }).data.items[0].id;
    const hqId = gas.apiDispatch({ action: 'admin.offices.list', token: adminToken }).data.items[0].id;
    const shiftId = gas.apiDispatch({ action: 'admin.shifts.list', token: adminToken }).data.items[0].id;

    // 1. Buat karyawan baru -> memverifikasi generatedTemporaryPassword dikembalikan 1x
    const empCreate = gas.apiDispatch({
      action: 'admin.employees.save',
      token: adminToken,
      payload: {
        employeeCode: 'EMP-300', fullName: 'Bima Sakti', email: 'bima@perusahaan.co.id',
        departmentId: deptId, defaultOfficeId: hqId, defaultShiftId: shiftId, createAccount: true
      }
    });
    assert.equal(empCreate.success, true);
    assert.ok(empCreate.data.generatedTemporaryPassword);

    // 2. Manual attendance upsert oleh Admin
    const manRes = gas.apiDispatch({
      action: 'admin.attendance.upsertManual',
      token: adminToken,
      payload: {
        employeeId: empCreate.data.id,
        attendanceDate: '2026-12-24',
        status: 'PRESENT',
        checkinTime: '2026-12-24T08:00:00+07:00',
        checkoutTime: '2026-12-24T17:00:00+07:00',
        notes: 'Input kehadiran tugas luar kota'
      }
    });
    assert.equal(manRes.success, true);
    assert.equal(manRes.data.workDurationMinutes, 480);

    // 3. Buat backup sebelum perubahan, tambah karyawan lagi, lalu restore ke snapshot backup
    const bkp = gas.apiDispatch({ action: 'admin.system.runBackup', token: adminToken });
    assert.equal(bkp.success, true);

    gas.apiDispatch({
      action: 'admin.employees.save',
      token: adminToken,
      payload: {
        employeeCode: 'EMP-301', fullName: 'Karyawan Sementara', email: 'temp@perusahaan.co.id',
        departmentId: deptId, defaultOfficeId: hqId, defaultShiftId: shiftId
      }
    });
    assert.equal(gas.apiDispatch({ action: 'admin.employees.list', token: adminToken }).data.items.length, 3);

    const restoreRes = gas.apiDispatch({
      action: 'admin.system.restoreFromBackup',
      token: adminToken,
      payload: { backupFileId: bkp.data.backupFileId }
    });
    assert.equal(restoreRes.success, true);
    assert.equal(restoreRes.data.restoredSheets, 15);
    assert.equal(gas.apiDispatch({ action: 'admin.employees.list', token: adminToken }).data.items.length, 2);

    // 4. Uji Lock Contention & Rollback Drive jika penulisan Sheet gagal saat check-in
    const bimaTok = gas.apiDispatch({
      action: 'auth.login',
      payload: { username: 'bima@perusahaan.co.id', password: empCreate.data.generatedTemporaryPassword }
    }).data.token;

    const filesBefore = gas._debug.driveFiles.size;
    gas._debug.setLockShouldFail(true);
    const failedCheckin = gas.apiDispatch({
      action: 'attendance.checkIn',
      token: bimaTok,
      payload: { officeId: hqId, latitude: -6.2246, longitude: 106.8097, accuracyMeters: 15, photoBase64: VALID_JPEG }
    });
    gas._debug.setLockShouldFail(false);

    assert.equal(failedCheckin.success, false);
    assert.equal(failedCheckin.error.code, 'LOCK_TIMEOUT');
    // Foto yang sempat terunggah ke Drive harus di-trash (rollback) karena insert Sheet gagal
    const uploadedNewFiles = Array.from(gas._debug.driveFiles.values()).slice(filesBefore);
    assert.ok(uploadedNewFiles.every(f => f.trashed === true), 'File Drive gagal check-in harus di-rollback');
  });
});
