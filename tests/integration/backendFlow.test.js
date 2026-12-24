const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { createGasContext } = require('../mocks/gasRuntime');

// Minimal valid JPEG base64 (starts with FF D8 FF E0)
const VALID_JPEG_DATA_URI = 'data:image/jpeg;base64,' + Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]).toString('base64');

describe('Integrasi End-to-End Backend GAS (apiDispatch)', () => {
  let gas;
  let adminToken;
  let empToken;
  let officeId;
  let deptId;
  let shiftId;

  beforeEach(() => {
    gas = createGasContext();
    const seedRes = gas.setupDatabaseAndSeed();
    assert.equal(seedRes.initialized, true);
    assert.equal(gas._debug.sheetsMap.size, 15, 'Harus terbentuk tepat 15 sheet di Google Sheets');

    // Login Admin perdana
    const admLogin = gas.apiDispatch({
      action: 'auth.login',
      payload: { username: 'admin@perusahaan.co.id', password: 'AdminTestPassword123!' }
    });
    assert.equal(admLogin.success, true);
    assert.equal(admLogin.data.session.roleCode, 'ADMIN');
    adminToken = admLogin.data.token;

    // Ambil master IDs
    const depts = gas.apiDispatch({ action: 'admin.departments.list', token: adminToken });
    const offices = gas.apiDispatch({ action: 'admin.offices.list', token: adminToken });
    const shifts = gas.apiDispatch({ action: 'admin.shifts.list', token: adminToken });
    deptId = depts.data.items[0].id;
    officeId = offices.data.items[0].id;
    shiftId = shifts.data.items[0].id;

    // Buat karyawan + akun EMPLOYEE
    const empCreate = gas.apiDispatch({
      action: 'admin.employees.save',
      token: adminToken,
      payload: {
        employeeCode: 'EMP-014',
        fullName: 'Rivan Pratama',
        email: 'rivan@perusahaan.co.id',
        departmentId: deptId,
        defaultOfficeId: officeId,
        defaultShiftId: shiftId,
        jobTitle: 'Software Engineer',
        createAccount: true,
        roleCode: 'EMPLOYEE',
        initialPassword: 'KaryawanPassword123!'
      }
    });
    assert.equal(empCreate.success, true);

    const empLogin = gas.apiDispatch({
      action: 'auth.login',
      payload: { username: 'rivan@perusahaan.co.id', password: 'KaryawanPassword123!' }
    });
    assert.equal(empLogin.success, true);
    assert.equal(empLogin.data.session.roleCode, 'EMPLOYEE');
    empToken = empLogin.data.token;
  });

  it('RBAC menolak EMPLOYEE mengakses endpoint Admin dan mencatat ke AuditLogs', () => {
    const res = gas.apiDispatch({ action: 'admin.dashboard.summary', token: empToken });
    assert.equal(res.success, false);
    assert.equal(res.error.code, 'FORBIDDEN');

    const audit = gas.apiDispatch({ action: 'admin.audit.list', token: adminToken, payload: { status: 'DENIED' } });
    assert.equal(audit.success, true);
    assert.ok(audit.data.items.some(a => a.action === 'RBAC_DENIED'));
  });

  it('Menolak check-in di luar radius, GPS akurasi rendah, dan checkout sebelum check-in', () => {
    // Check-out tanpa check-in
    const earlyOut = gas.apiDispatch({
      action: 'attendance.checkOut',
      token: empToken,
      payload: { officeId, latitude: -6.2246, longitude: 106.8097, accuracyMeters: 15, photoBase64: VALID_JPEG_DATA_URI }
    });
    assert.equal(earlyOut.success, false);
    assert.equal(earlyOut.error.code, 'NOT_FOUND');

    // Akurasi GPS terlalu buruk (>100m)
    const lowAcc = gas.apiDispatch({
      action: 'attendance.checkIn',
      token: empToken,
      payload: { officeId, latitude: -6.2246, longitude: 106.8097, accuracyMeters: 250, photoBase64: VALID_JPEG_DATA_URI }
    });
    assert.equal(lowAcc.success, false);
    assert.equal(lowAcc.error.code, 'GPS_LOW_ACCURACY');

    // Di luar radius (>150m)
    const farRes = gas.apiDispatch({
      action: 'attendance.checkIn',
      token: empToken,
      payload: { officeId, latitude: -6.235, longitude: 106.82, accuracyMeters: 15, photoBase64: VALID_JPEG_DATA_URI }
    });
    assert.equal(farRes.success, false);
    assert.equal(farRes.error.code, 'OUTSIDE_GEOFENCE');
  });

  it('Check-In -> Idempotency -> Cegah Double Check-In -> Drive Private -> Check-Out sukses', () => {
    const idemKey = gas.UuidUtil.generate();
    const ci1 = gas.apiDispatch({
      action: 'attendance.checkIn',
      token: empToken,
      payload: {
        idempotencyKey: idemKey,
        officeId,
        latitude: -6.2246,
        longitude: 106.8097,
        accuracyMeters: 15,
        clientTimestamp: new Date().toISOString(),
        photoBase64: VALID_JPEG_DATA_URI
      }
    });
    assert.equal(ci1.success, true);
    assert.ok(ci1.data.checkinPhotoFileId);

    // Pastikan foto di Google Drive berizin PRIVATE
    const driveFile = gas._debug.driveFiles.get(ci1.data.checkinPhotoFileId);
    assert.equal(driveFile.access, 'PRIVATE');
    assert.equal(driveFile.permission, 'NONE');

    // Idempotency key yang sama mengembalikan hasil yang sama tanpa error/duplikat
    const ciSameKey = gas.apiDispatch({
      action: 'attendance.checkIn',
      token: empToken,
      payload: {
        idempotencyKey: idemKey,
        officeId,
        latitude: -6.2246,
        longitude: 106.8097,
        accuracyMeters: 15,
        photoBase64: VALID_JPEG_DATA_URI
      }
    });
    assert.equal(ciSameKey.success, true);
    assert.equal(ciSameKey.data.id, ci1.data.id);

    // Key berbeda pada hari yang sama -> ditolak sebagai double check-in
    const ciDup = gas.apiDispatch({
      action: 'attendance.checkIn',
      token: empToken,
      payload: {
        idempotencyKey: gas.UuidUtil.generate(),
        officeId,
        latitude: -6.2246,
        longitude: 106.8097,
        accuracyMeters: 15,
        photoBase64: VALID_JPEG_DATA_URI
      }
    });
    assert.equal(ciDup.success, false);
    assert.equal(ciDup.error.code, 'CONFLICT');

    // Check-Out sukses
    const co = gas.apiDispatch({
      action: 'attendance.checkOut',
      token: empToken,
      payload: {
        idempotencyKey: gas.UuidUtil.generate(),
        officeId,
        latitude: -6.2246,
        longitude: 106.8097,
        accuracyMeters: 12,
        photoBase64: VALID_JPEG_DATA_URI
      }
    });
    assert.equal(co.success, true);
    assert.ok(co.data.checkoutTime);
    assert.ok(co.data.checkoutPhotoFileId);

    // Verifikasi preview foto terotorisasi untuk Employee pemilik dan Admin
    const prevEmp = gas.apiDispatch({ action: 'files.getPreview', token: empToken, payload: { fileId: ci1.data.checkinPhotoFileId } });
    assert.equal(prevEmp.success, true);
    assert.ok(prevEmp.data.dataUri.startsWith('data:image/jpeg;base64,'));

    // IDOR: Employee lain tidak boleh mengakses foto milik Rivan
    const emp2Create = gas.apiDispatch({
      action: 'admin.employees.save',
      token: adminToken,
      payload: {
        employeeCode: 'EMP-099',
        fullName: 'Siti Rahma',
        email: 'siti@perusahaan.co.id',
        departmentId: deptId,
        defaultOfficeId: officeId,
        defaultShiftId: shiftId,
        createAccount: true,
        initialPassword: 'SitiPassword123!'
      }
    });
    assert.equal(emp2Create.success, true);
    const emp2Login = gas.apiDispatch({
      action: 'auth.login',
      payload: { username: 'siti@perusahaan.co.id', password: 'SitiPassword123!' }
    });
    const idorPhoto = gas.apiDispatch({ action: 'files.getPreview', token: emp2Login.data.token, payload: { fileId: ci1.data.checkinPhotoFileId } });
    assert.equal(idorPhoto.success, false);
    assert.equal(idorPhoto.error.code, 'FORBIDDEN');
  });

  it('CRUD Admin Master Data (Kantor, Shift, Jadwal Massal, Libur, Pengaturan) berjalan penuh', () => {
    const offSave = gas.apiDispatch({
      action: 'admin.offices.save',
      token: adminToken,
      payload: { code: 'BR-BDG', name: 'Cabang Bandung', address: 'Jl. Asia Afrika', latitude: -6.9218, longitude: 107.6071, radiusMeters: 120 }
    });
    assert.equal(offSave.success, true);

    const shSave = gas.apiDispatch({
      action: 'admin.shifts.save',
      token: adminToken,
      payload: { code: 'SHF-MALAM', name: 'Shift Malam', startTime: '21:00', endTime: '06:00', gracePeriodMinutes: 10 }
    });
    assert.equal(shSave.success, true);

    const empList = gas.apiDispatch({ action: 'admin.employees.list', token: adminToken });
    const empId = empList.data.items[0].id;
    const bulkSched = gas.apiDispatch({
      action: 'admin.schedules.bulkAssign',
      token: adminToken,
      payload: { employeeIds: [empId], startDate: '2027-02-01', endDate: '2027-02-03', shiftId: shSave.data.id, officeId: offSave.data.id }
    });
    assert.equal(bulkSched.success, true);
    assert.equal(bulkSched.data.assignedCount, 3);

    const holSave = gas.apiDispatch({
      action: 'admin.holidays.save',
      token: adminToken,
      payload: { holidayDate: '2027-08-17', name: 'HUT RI', holidayType: 'NATIONAL' }
    });
    assert.equal(holSave.success, true);

    const setSave = gas.apiDispatch({
      action: 'admin.settings.updateBulk',
      token: adminToken,
      payload: { settings: [{ key: 'MAX_GPS_ACCURACY_METERS', value: '80' }] }
    });
    assert.equal(setSave.success, true);
  });

  it('Alur Pengajuan Izin & Koreksi Absensi + Persetujuan Admin + Rekap Laporan', () => {
    // Gunakan tanggal hari kerja masa depan untuk izin
    const lvCreate = gas.apiDispatch({
      action: 'leave.create',
      token: empToken,
      payload: {
        idempotencyKey: gas.UuidUtil.generate(),
        leaveType: 'ANNUAL_LEAVE',
        startDate: '2027-01-11',
        endDate: '2027-01-12',
        reason: 'Cuti keluarga terencana'
      }
    });
    assert.equal(lvCreate.success, true);
    assert.equal(lvCreate.data.status, 'PENDING');

    const lvApprove = gas.apiDispatch({
      action: 'admin.leave.review',
      token: adminToken,
      payload: { leaveId: lvCreate.data.id, decision: 'APPROVED', reviewNotes: 'Disetujui' }
    });
    assert.equal(lvApprove.success, true);
    assert.equal(lvApprove.data.status, 'APPROVED');

    // Koreksi absensi kemarin
    const yesterday = gas.DateUtil.addDaysYmd(gas.DateUtil.formatYmd(new Date()), -1);
    const crCreate = gas.apiDispatch({
      action: 'correction.create',
      token: empToken,
      payload: {
        idempotencyKey: gas.UuidUtil.generate(),
        targetDate: yesterday,
        correctionType: 'MISSED_CHECKIN',
        requestedCheckinTime: `${yesterday}T08:00:00+07:00`,
        requestedCheckoutTime: `${yesterday}T17:00:00+07:00`,
        reason: 'Lupa melakukan check-in saat datang pagi'
      }
    });
    assert.equal(crCreate.success, true);

    const crApprove = gas.apiDispatch({
      action: 'admin.correction.review',
      token: adminToken,
      payload: { correctionId: crCreate.data.id, decision: 'APPROVED', reviewNotes: 'Terkonfirmasi' }
    });
    assert.equal(crApprove.success, true);
    assert.equal(crApprove.data.status, 'APPROVED');

    // Laporan bulanan & dashboard admin
    const rep = gas.apiDispatch({ action: 'admin.reports.monthlySummary', token: adminToken, payload: {} });
    assert.equal(rep.success, true);
    assert.ok(rep.data.items.length >= 2);
  });

  it('Brute-force lockout, Logout & Proteksi Admin Terakhir', () => {
    // Logout employee token -> token lama ditolak
    const out = gas.apiDispatch({ action: 'auth.logout', token: empToken });
    assert.equal(out.success, true);
    const afterOut = gas.apiDispatch({ action: 'attendance.getTodayStatus', token: empToken });
    assert.equal(afterOut.success, false);
    assert.equal(afterOut.error.code, 'UNAUTHORIZED');

    // Proteksi tidak bisa menonaktifkan satu-satunya Admin aktif
    const users = gas.apiDispatch({ action: 'admin.users.list', token: adminToken });
    const adminUser = users.data.items.find(u => u.roleCode === 'ADMIN');
    const demote = gas.apiDispatch({
      action: 'admin.users.updateStatusAndRole',
      token: adminToken,
      payload: { userId: adminUser.id, roleCode: 'EMPLOYEE' }
    });
    assert.equal(demote.success, false);
    assert.equal(demote.error.code, 'CONFLICT');

    // Brute force 5x gagal login mengunci akun
    for (let i = 0; i < 5; i++) {
      gas.apiDispatch({
        action: 'auth.login',
        payload: { username: 'rivan@perusahaan.co.id', password: 'WrongPassword!' }
      });
    }
    const lockedRes = gas.apiDispatch({
      action: 'auth.login',
      payload: { username: 'rivan@perusahaan.co.id', password: 'KaryawanPassword123!' }
    });
    assert.equal(lockedRes.success, false);
    assert.equal(lockedRes.error.code, 'ACCOUNT_LOCKED');
  });
});
