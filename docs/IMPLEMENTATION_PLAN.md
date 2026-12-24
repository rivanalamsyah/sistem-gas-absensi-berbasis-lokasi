# Rencana Implementasi Bertahap — Employee Attendance Management System

> **Versi Dokumen:** 1.0.0  
> **Prinsip Eksekusi:** Pembangunan dilakukan secara inkremental per fase dengan *quality gate* (unit test + verifikasi staging) di akhir setiap fase sebelum melangkah ke fase berikutnya.

---

## Ringkasan Fase Pengembangan

```mermaid
flowchart LR
    F0["Fase 0\nAudit & Arsitektur\n(Selesai)"] --> F1["Fase 1\nFondasi GAS, Clasp\n& Core Utilities"]
    F1 --> F2["Fase 2\nSheet Schema Seeder\n& Repository Layer"]
    F2 --> F3["Fase 3\nMiddleware, Auth\n& RBAC Engine"]
    F3 --> F4["Fase 4\nOperasional Employee\n(Geo, Drive, Check-In/Out)"]
    F4 --> F5["Fase 5\nShift, Jadwal, Izin\n& Koreksi Absensi"]
    F5 --> F6["Fase 6\nAdmin Dashboard,\nLaporan & Audit UI"]
    F6 --> F7["Fase 7\nTesting, Hardening,\nUAT & Go-Live"]
```

---

## Fase 0: Audit Proyek, Perancangan Arsitektur & Dokumentasi (Fase Saat Ini)
- **Status:** Selesai / Sedang Difinalisasi.
- **Deliverables:**
  - Audit direktori proyek dan kesiapan toolchain (`Node.js`, `npm`, `clasp`, `git`).
  - 7 dokumen teknis lengkap (`SYSTEM_ARCHITECTURE.md`, `DATABASE_DESIGN.md`, `USER_ROLES.md`, `API_DOCUMENTATION.md`, `SECURITY.md`, `DEVELOPMENT_GUIDE.md`, `IMPLEMENTATION_PLAN.md`).
  - Kerangka direktori modular dan konfigurasi dasar (`.gitignore`, `.claspignore`, `.clasp.json.example`, `src/appsscript.json`, `package.json`, `README.md`).
- **Kriteria Selesai:** Seluruh dokumen konsisten lintas modul, skema 15 tabel terdefinisi, dan tidak ada kode fitur yang dibangun prematur.

---

## Fase 1: Setup Proyek GAS, `clasp`, Konfigurasi & Core Utilities
- **Tujuan:** Menyiapkan lingkungan eksekusi lokal-ke-GAS, konfigurasi dasar, utilitas inti, dan fondasi test runner Jest + GAS Mocks.
- **Ruang Lingkup Tugas:**
  1. Inisialisasi Git, `clasp login`, pembuatan Spreadsheet & Drive Root Folder untuk *Staging*, serta pengisian `ScriptProperties`.
  2. Implementasi `src/backend/config/AppConfig.gs` dan `src/backend/config/SheetSchema.gs`.
  3. Implementasi seluruh utilitas di `src/backend/utils/`: `UuidUtil.gs`, `CryptoUtil.gs`, `DateUtil.gs`, `GeoUtil.gs` (Haversine), `LockUtil.gs`, `CacheUtil.gs`, `ResponseUtil.gs`.
  4. Implementasi `src/Code.gs` dasar (`doGet`, `include`, kerangka `apiDispatch`) dan `tests/mocks/` dasar.
- **Kriteria Penerimaan (Exit Gate):**
  - `clasp push` sukses ke lingkungan Staging.
  - Unit test Jest untuk `UuidUtil`, `CryptoUtil`, `DateUtil`, `GeoUtil`, dan `ResponseUtil` lulus 100%.

---

## Fase 2: Database Initializer & Repository Layer (15 Sheets)
- **Tujuan:** Membangun mekanisme inisialisasi skema Google Sheets otomatis dan seluruh lapisan akses data (*Repository Pattern*).
- **Ruang Lingkup Tugas:**
  1. Implementasi `DatabaseSetup.gs` (fungsi idempoten untuk membuat 15 sheet beserta header kolom kanonik, `DataValidation` dropdown, dan *seed data* awal untuk `Roles` [`ADMIN`, `EMPLOYEE`], `Permissions`, `RolePermissions`, `Settings`, serta 1 akun Admin awal).
  2. Implementasi `BaseRepository.gs` dengan *batch read/write*, pemetaan header dinamis, `LockUtil` saat mutasi, dan integrasi `CacheUtil` untuk tabel master.
  3. Implementasi 15 domain repositories (`UserRepository`, `EmployeeRepository`, `RoleRepository`, `PermissionRepository`, `RolePermissionRepository`, `DepartmentRepository`, `OfficeRepository`, `ShiftRepository`, `ScheduleRepository`, `AttendanceRepository`, `LeaveRequestRepository`, `HolidayRepository`, `AttendanceCorrectionRepository`, `AuditLogRepository`, `SettingRepository`).
- **Kriteria Penerimaan (Exit Gate):**
  - Script seeder berhasil membentuk 15 sheet terstruktur di Google Sheets Staging tanpa duplikasi saat dijalankan ulang.
  - Integration test berbasis mock memverifikasi operasi CRUD, integritas UUID, dan invalidasi cache.

---

## Fase 3: Middleware Keamanan, Autentikasi & RBAC
- **Tujuan:** Menegakkan keamanan akses dan isolasi role `ADMIN` vs `EMPLOYEE` sebelum fitur bisnis dibangun.
- **Ruang Lingkup Tugas:**
  1. Implementasi `RateLimitMiddleware.gs`, `AuthMiddleware.gs`, `RbacMiddleware.gs`, `ValidationMiddleware.gs`.
  2. Implementasi `AuthService.gs` (`login`, `logout`, `getSession`, `changePassword`, brute-force lockout) dan `AuditService.gs`.
  3. Implementasi UI Frontend dasar: `index.html` shell responsif, `login.html`, `api-client.js.html`, `state.js.html`, `router.js.html`, serta komponen navigasi mobile & desktop.
- **Kriteria Penerimaan (Exit Gate):**
  - Login dengan sandi valid menghasilkan token sesi di `CacheService`; 5x gagal login mengunci akun sementara.
  - Request ke endpoint `admin.*` menggunakan token `EMPLOYEE` ditolak dengan `FORBIDDEN` dan tercatat di `AuditLogs`.

---

## Fase 4: Fitur Inti Absensi Karyawan (Geofencing, Selfie Drive, Check-In/Out)
- **Tujuan:** Menyelesaikan alur operasional harian karyawan dari smartphone dan desktop.
- **Ruang Lingkup Tugas:**
  1. Implementasi `GeoService.gs` (validasi jarak Haversine & ambang batas akurasi GPS) dan `DriveStorageService.gs` (validasi *magic bytes*, penyimpanan terstruktur `/Selfies/YYYY/MM/DD/`, serta endpoint `files.getPreview` terotorisasi).
  2. Implementasi `AttendanceService.gs` (`getTodayStatus`, `checkIn`, `checkOut`, `getMyHistory`, dukungan *overnight shift*).
  3. Implementasi UI Frontend Karyawan: `employee-dashboard.html`, `camera-capture.html`, `geo-camera.js.html`, `employee-history.html`, dan `employee-views.js.html`.
- **Kriteria Penerimaan (Exit Gate):**
  - Check-in di dalam radius kantor sukses menyimpan baris `Attendance` + foto selfie di Drive; di luar radius ditolak `OUTSIDE_GEOFENCE`.
  - Uji coba di smartphone (kompresi canvas < 100 KB, kamera depan, izin GPS) berjalan lancar.

---

## Fase 5: Manajemen Master Organisasi, Shift, Jadwal, Izin & Koreksi
- **Tujuan:** Melengkapi seluruh alur *self-service* pengajuan karyawan dan manajemen operasional oleh Admin.
- **Ruang Lingkup Tugas:**
  1. Implementasi `EmployeeService.gs`, `OrganizationService.gs` (Departments, Offices, Holidays), `ShiftScheduleService.gs` (Shifts & bulk schedule assignment), `SettingService.gs`.
  2. Implementasi `LeaveService.gs` (pengajuan izin/cuti + lampiran + persetujuan Admin yang menyinkronkan status `ON_LEAVE`).
  3. Implementasi `CorrectionService.gs` (pengajuan koreksi + persetujuan Admin yang memperbarui `Attendance` secara atomik).
  4. Implementasi UI Karyawan (`employee-requests.html`) dan UI Admin manajemen master (`admin-employees.html`, `admin-offices.html`, `admin-shifts-schedules.html`, `admin-approvals.html`).
- **Kriteria Penerimaan (Exit Gate):**
  - Admin dapat membuat karyawan baru, mengatur koordinat/radius kantor, membuat jadwal massal, dan menyetujui/menolak izin serta koreksi.
  - Seluruh perubahan terekam di `AuditLogs` dengan diff `before_json`/`after_json`.

---

## Fase 6: Admin Monitoring Dashboard, Laporan, Audit Log & Pengaturan
- **Tujuan:** Memberikan visibilitas penuh kepada Admin untuk memantau kehadiran harian dan menghasilkan laporan bulanan.
- **Ruang Lingkup Tugas:**
  1. Implementasi `ReportService.gs` (rekap bulanan per karyawan/departemen, ekspor CSV aman anti formula injection, dan HTML siap cetak via `src/templates/attendance-report-print.html`).
  2. Implementasi UI `admin-dashboard.html` (ringkasan real-time harian + inspeksi foto selfie), `admin-reports.html`, `admin-settings.html`, dan penampil `AuditLogs`.
- **Kriteria Penerimaan (Exit Gate):**
  - Perhitungan rekap bulanan (hadir, telat, pulang awal, izin, sakit, alpha) cocok 100% dengan data transaksi uji.
  - Ekspor CSV dan tampilan cetak laporan berfungsi di desktop.

---

## Fase 7: Pengujian Beban, Security Hardening, UAT & Rollout Produksi
- **Tujuan:** Memastikan keandalan sistem pada skala 50–200 karyawan sebelum digunakan resmi.
- **Ruang Lingkup Tugas:**
  1. Uji *concurrency* (simulasi 10–20 check-in berdekatan untuk memverifikasi `LockService` dan tidak ada baris tertimpa/hilang).
  2. Audit keamanan ulang terhadap seluruh endpoint (IDOR, XSS, kebocoran field sensitif, masa berlaku sesi).
  3. *User Acceptance Testing* (UAT) dengan perwakilan karyawan (Android & iOS) serta Admin HR/Operasional.
  4. Provisioning Spreadsheet & Drive **Production**, migrasi/seed data master karyawan nyata, deployment Production Web App, dan penyusunan SOP pengarsipan tahunan.
- **Kriteria Penerimaan (Exit Gate):**
  - Seluruh test unit & integrasi lulus, nol temuan keamanan kritikal, waktu respon check-in rata-rata < 5 detik pada jaringan seluler standar, dan persetujuan Go-Live dari pemangku kepentingan.
