/**
 * DatabaseSetup — Inisialisasi Idempoten 15 Sheet + Data Validation + Seed Data Awal
 * Jalankan fungsi `setupDatabaseAndSeed()` sekali dari editor GAS setelah mengatur ScriptProperties.
 */
var DatabaseSetup = (function () {
  var PERMISSION_CATALOG = [
    { code: 'profile:read_self', module: 'auth', action: 'read_self', description: 'Melihat profil pribadi' },
    { code: 'auth:change_password', module: 'auth', action: 'change_password', description: 'Mengubah sandi sendiri' },
    { code: 'attendance:checkin', module: 'attendance', action: 'checkin', description: 'Check-in lokasi & selfie' },
    { code: 'attendance:checkout', module: 'attendance', action: 'checkout', description: 'Check-out lokasi & selfie' },
    { code: 'attendance:read_self', module: 'attendance', action: 'read_self', description: 'Membaca riwayat absensi pribadi' },
    { code: 'schedule:read_self', module: 'schedules', action: 'read_self', description: 'Membaca jadwal pribadi' },
    { code: 'holiday:read', module: 'holidays', action: 'read', description: 'Membaca kalender libur' },
    { code: 'office:read_assigned', module: 'offices', action: 'read_assigned', description: 'Membaca kantor penugasan' },
    { code: 'leave:create_self', module: 'leave', action: 'create_self', description: 'Mengajukan izin/cuti pribadi' },
    { code: 'leave:read_self', module: 'leave', action: 'read_self', description: 'Membaca daftar izin pribadi' },
    { code: 'leave:cancel_self', module: 'leave', action: 'cancel_self', description: 'Membatalkan izin pending pribadi' },
    { code: 'correction:create_self', module: 'corrections', action: 'create_self', description: 'Mengajukan koreksi pribadi' },
    { code: 'correction:read_self', module: 'corrections', action: 'read_self', description: 'Membaca koreksi pribadi' },
    { code: 'correction:cancel_self', module: 'corrections', action: 'cancel_self', description: 'Membatalkan koreksi pending pribadi' },
    // Admin Permissions
    { code: 'admin:dashboard:read', module: 'dashboard', action: 'read', description: 'Melihat dashboard admin' },
    { code: 'admin:employees:read', module: 'employees', action: 'read', description: 'Melihat daftar karyawan' },
    { code: 'admin:employees:write', module: 'employees', action: 'write', description: 'Mengelola data karyawan' },
    { code: 'admin:users:manage', module: 'users', action: 'manage', description: 'Mengelola akun & role' },
    { code: 'admin:departments:manage', module: 'departments', action: 'manage', description: 'Mengelola departemen' },
    { code: 'admin:offices:manage', module: 'offices', action: 'manage', description: 'Mengelola kantor & geofence' },
    { code: 'admin:shifts:manage', module: 'shifts', action: 'manage', description: 'Mengelola shift kerja' },
    { code: 'admin:schedules:manage', module: 'schedules', action: 'manage', description: 'Mengelola jadwal kerja' },
    { code: 'admin:holidays:manage', module: 'holidays', action: 'manage', description: 'Mengelola hari libur' },
    { code: 'admin:attendance:read_all', module: 'attendance', action: 'read_all', description: 'Melihat seluruh data absensi' },
    { code: 'admin:attendance:write', module: 'attendance', action: 'write', description: 'Input/ubah manual absensi' },
    { code: 'admin:leave:review', module: 'leave', action: 'review', description: 'Menyetujui/menolak izin' },
    { code: 'admin:correction:review', module: 'corrections', action: 'review', description: 'Menyetujui/menolak koreksi' },
    { code: 'admin:reports:export', module: 'reports', action: 'export', description: 'Melihat & mengekspor laporan' },
    { code: 'admin:audit:read', module: 'audit', action: 'read', description: 'Membaca audit log' },
    { code: 'admin:settings:manage', module: 'settings', action: 'manage', description: 'Mengelola konfigurasi sistem' }
  ];

  var DEFAULT_SETTINGS = [
    { key: 'COMPANY_NAME', value: 'PT Nusantara Teknologi Mandiri', value_type: 'STRING', category: 'GENERAL', description: 'Nama resmi perusahaan pada header dan laporan' },
    { key: 'DEFAULT_TIMEZONE', value: 'Asia/Jakarta', value_type: 'STRING', category: 'GENERAL', description: 'Zona waktu standar pencatatan absensi' },
    { key: 'MAX_GPS_ACCURACY_METERS', value: '100', value_type: 'NUMBER', category: 'ATTENDANCE', description: 'Batas maksimal akurasi GPS yang diterima (meter)' },
    { key: 'SELFIE_REQUIRED_CHECKIN', value: 'true', value_type: 'BOOLEAN', category: 'ATTENDANCE', description: 'Wajibkan pengambilan selfie kamera depan saat check-in' },
    { key: 'SELFIE_REQUIRED_CHECKOUT', value: 'true', value_type: 'BOOLEAN', category: 'ATTENDANCE', description: 'Wajibkan pengambilan selfie kamera depan saat check-out' },
    { key: 'MAX_CORRECTION_LOOKBACK_DAYS', value: '7', value_type: 'NUMBER', category: 'ATTENDANCE', description: 'Batas hari mundur pengajuan koreksi absensi' },
    { key: 'ALLOW_ANY_ACTIVE_OFFICE_CHECKIN', value: 'false', value_type: 'BOOLEAN', category: 'ATTENDANCE', description: 'Izinkan karyawan check-in di kantor selain kantor tugasnya' },
    { key: 'SESSION_TTL_MINUTES', value: '360', value_type: 'NUMBER', category: 'SECURITY', description: 'Durasi sesi login aktif dalam menit (maks 360)' },
    { key: 'MAX_FAILED_LOGIN_ATTEMPTS', value: '5', value_type: 'NUMBER', category: 'SECURITY', description: 'Batas salah password sebelum akun dikunci sementara' },
    { key: 'BACKUP_RETENTION_DAYS', value: '30', value_type: 'NUMBER', category: 'STORAGE', description: 'Lama penyimpanan file backup Spreadsheet di Drive (hari)' },
    { key: 'ATTENDANCE_RETENTION_DAYS', value: '365', value_type: 'NUMBER', category: 'STORAGE', description: 'Umur data Attendance sebelum diarsipkan ke Spreadsheet arsip (hari)' },
    { key: 'AUDIT_RETENTION_DAYS', value: '90', value_type: 'NUMBER', category: 'STORAGE', description: 'Umur AuditLogs sebelum diarsipkan ke Spreadsheet arsip (hari)' }
  ];

  function setupSheetsAndValidations_() {
    var ss = SpreadsheetApp.openById(AppConfig.getSpreadsheetId());
    var schemaMap = SheetSchema.SHEETS;
    var keys = Object.keys(schemaMap);

    for (var i = 0; i < keys.length; i++) {
      var def = schemaMap[keys[i]];
      var sheet = ss.getSheetByName(def.name);
      if (!sheet) {
        sheet = ss.insertSheet(def.name);
      }
      if (sheet.getLastRow() === 0) {
        sheet.getRange(1, 1, 1, def.columns.length).setValues([def.columns]);
        sheet.setFrozenRows(1);
        var headerRange = sheet.getRange(1, 1, 1, def.columns.length);
        headerRange.setFontWeight('bold');
        headerRange.setBackground('#EFF6FF');
      }
      // Set kolom string/tanggal/jam ke Plain Text (@) agar Sheets tidak mengubah HH:mm atau YYYY-MM-DD menjadi Date
      var maxRows = Math.max(sheet.getMaxRows(), 200);
      for (var c = 0; c < def.columns.length; c++) {
        var colName = def.columns[c];
        if (colName !== 'latitude' && colName !== 'longitude' && colName !== 'radius_meters' &&
            colName !== 'late_minutes' && colName !== 'early_leave_minutes' && colName !== 'work_duration_minutes' &&
            colName !== 'grace_period_minutes' && colName !== 'early_checkout_tolerance_minutes' &&
            colName !== 'break_duration_minutes' && colName !== 'failed_login_attempts' && colName !== 'total_days' &&
            colName.indexOf('_lat') === -1 && colName.indexOf('_lng') === -1 &&
            colName.indexOf('_accuracy_m') === -1 && colName.indexOf('_distance_m') === -1) {
          sheet.getRange(2, c + 1, maxRows - 1, 1).setNumberFormat('@');
        }
        if (def.validations && def.validations[colName]) {
          var rule = SpreadsheetApp.newDataValidation()
            .requireValueInList(def.validations[colName], true)
            .setAllowInvalid(false)
            .build();
          sheet.getRange(2, c + 1, maxRows - 1, 1).setDataValidation(rule);
        }
      }
    }
  }

  function seedInitialData_() {
    BaseRepository.resetMemo();
    var nowIso = DateUtil.formatIso(new Date());

    // 1. Roles (Hanya ADMIN & EMPLOYEE)
    var existingRoles = RoleRepository.findAll();
    var adminRole = RoleRepository.findByCode('ADMIN');
    var empRole = RoleRepository.findByCode('EMPLOYEE');
    if (!adminRole) {
      adminRole = RoleRepository.insert({
        id: UuidUtil.generate(), code: 'ADMIN', name: 'Administrator',
        description: 'Kewenangan penuh pengelolaan sistem', is_system: true, is_active: true
      });
    }
    if (!empRole) {
      empRole = RoleRepository.insert({
        id: UuidUtil.generate(), code: 'EMPLOYEE', name: 'Karyawan',
        description: 'Akses mandiri absensi, riwayat, izin, dan koreksi', is_system: true, is_active: true
      });
    }

    // 2. Permissions & RolePermissions
    var existingPerms = PermissionRepository.findAll();
    var permByCode = {};
    existingPerms.forEach(function (p) { permByCode[p.code] = p; });
    var toInsertPerms = [];
    PERMISSION_CATALOG.forEach(function (p) {
      if (!permByCode[p.code]) {
        var row = Object.assign({ id: UuidUtil.generate(), created_at: nowIso }, p);
        toInsertPerms.push(row);
        permByCode[p.code] = row;
      }
    });
    if (toInsertPerms.length) PermissionRepository.insertBatch(toInsertPerms);

    var existingRp = RolePermissionRepository.findAll();
    var rpSet = {};
    existingRp.forEach(function (rp) { rpSet[rp.role_id + ':' + rp.permission_id] = true; });
    var toInsertRp = [];
    PERMISSION_CATALOG.forEach(function (p) {
      var pid = permByCode[p.code].id;
      if (!rpSet[adminRole.id + ':' + pid]) {
        toInsertRp.push({ id: UuidUtil.generate(), role_id: adminRole.id, permission_id: pid, created_at: nowIso });
      }
      if (p.code.indexOf('admin:') !== 0 && !rpSet[empRole.id + ':' + pid]) {
        toInsertRp.push({ id: UuidUtil.generate(), role_id: empRole.id, permission_id: pid, created_at: nowIso });
      }
    });
    if (toInsertRp.length) RolePermissionRepository.insertBatch(toInsertRp);

    // 3. Settings
    var existingSettings = SettingRepository.findAll();
    var settingKeys = {};
    existingSettings.forEach(function (s) { settingKeys[s.key] = true; });
    var toInsertSettings = [];
    DEFAULT_SETTINGS.forEach(function (s) {
      if (!settingKeys[s.key]) {
        toInsertSettings.push(Object.assign({ id: UuidUtil.generate(), updated_by: '', updated_at: nowIso }, s));
      }
    });
    if (toInsertSettings.length) SettingRepository.insertBatch(toInsertSettings);

    // 4. Master awal (hanya jika belum ada)
    var dept = DepartmentRepository.findAll()[0];
    if (!dept) {
      dept = DepartmentRepository.insert({
        id: UuidUtil.generate(), code: 'HRD', name: 'Human Resources & Operations',
        head_employee_id: '', description: 'Unit utama pengelola SDM', is_active: true
      });
    }
    var office = OfficeRepository.findAll()[0];
    if (!office) {
      office = OfficeRepository.insert({
        id: UuidUtil.generate(), code: 'HQ-JKT', name: 'Kantor Pusat Jakarta',
        address: 'Jl. Jend. Sudirman Kav. 52, Jakarta', latitude: -6.2246, longitude: 106.8097,
        radius_meters: 150, timezone: 'Asia/Jakarta', is_active: true
      });
    }
    var shift = ShiftRepository.findAll()[0];
    if (!shift) {
      shift = ShiftRepository.insert({
        id: UuidUtil.generate(), code: 'SHF-PAGI', name: 'Reguler Pagi',
        start_time: '08:00', end_time: '17:00', is_overnight: false,
        grace_period_minutes: 15, early_checkout_tolerance_minutes: 10, break_duration_minutes: 60, is_active: true
      });
    }

    // 5. Akun Admin Perdana (jika Users masih kosong)
    if (UserRepository.findAll(true).length === 0) {
      var adminEmp = EmployeeRepository.insert({
        id: UuidUtil.generate(), employee_code: 'EMP-001', full_name: 'Administrator Sistem',
        email: 'admin@perusahaan.co.id', phone: '', department_id: dept.id,
        default_office_id: office.id, default_shift_id: shift.id,
        job_title: 'System Administrator', employment_status: 'ACTIVE', join_date: DateUtil.formatYmd(new Date())
      });
      var initialPwd = AppConfig.getOptionalProp('INITIAL_ADMIN_PASSWORD', '');
      var generatedTemp = false;
      if (!initialPwd) {
        initialPwd = 'Adm-' + UuidUtil.generate().substring(0, 10) + '!';
        generatedTemp = true;
      }
      var salt = CryptoUtil.generateSalt();
      var hash = CryptoUtil.hashPassword(initialPwd, salt);
      UserRepository.insert({
        id: UuidUtil.generate(), employee_id: adminEmp.id, role_id: adminRole.id,
        username: 'admin@perusahaan.co.id', password_hash: hash, password_salt: salt,
        status: 'ACTIVE', failed_login_attempts: 0, locked_until: '',
        must_change_password: true, last_login_at: ''
      });
      if (generatedTemp) {
        Logger.log('Akun Admin perdana dibuat: admin@perusahaan.co.id | Kata sandi sementara: ' + initialPwd);
      }
    }
    return { initialized: true, rolesCount: existingRoles.length || 2 };
  }

  function setupDatabaseAndSeed() {
    setupSheetsAndValidations_();
    return seedInitialData_();
  }

  return {
    setupDatabaseAndSeed: setupDatabaseAndSeed,
    PERMISSION_CATALOG: PERMISSION_CATALOG,
    DEFAULT_SETTINGS: DEFAULT_SETTINGS
  };
})();
