# Laporan Audit Keamanan & Kesiapan Produksi

> **Tanggal Audit:** 2026-12-25  
> **Cakupan:** Seluruh backend Google Apps Script (`src/backend/`, `src/Code.gs`), template (`src/templates/`), dan frontend (`src/frontend/`)  
> **Status Kesiapan:** **Siap Uji Staging / UAT Google Workspace (Belum Go-Live Production sebelum UAT Perangkat Nyata & Setup Trigger Selesai)**

---

## 1. Ringkasan Hasil Audit per Domain Keamanan

| Domain Keamanan | Mekanisme Terpasang | Status | Catatan Verifikasi |
| :--- | :--- | :---: | :--- |
| **Authentication** | Salted iterative HMAC-SHA256 (`CryptoUtil.gs`), *constant-time comparison*, brute-force lockout (`MAX_FAILED_LOGIN_ATTEMPTS`), dan `must_change_password`. | **Lulus** | Diuji pada `tests/unit/utils.test.js` & `tests/integration/backendFlow.test.js`. |
| **Authorization & Role Enforcement** | Ketat hanya 2 role (`ADMIN`, `EMPLOYEE`) melalui `RbacMiddleware.gs` + `RolePermissions`. Penolakan `EMPLOYEE` pada endpoint `admin.*` dicatat ke `AuditLogs`. | **Lulus** | Diuji pada `backendFlow.test.js`. |
| **Session Management** | Token `sessionId.hmacSignature` diverifikasi `CryptoUtil.verifySessionToken`, disimpan di `CacheService`, mendukung `auth.logout` dan revokasi massal (`revoked_user_<id>`). | **Lulus** | Diuji logout, perubahan role/status, dan reset sandi. |
| **Google Drive Access** | Foto selfie & lampiran disimpan dengan `DriveApp.Access.PRIVATE` + `Permission.NONE`, tanpa link publik. Akses pratinjau hanya lewat `files.getPreview` dengan pengecekan kepemilikan (anti-IDOR). | **Lulus** | Diuji anti-IDOR lintas karyawan di `backendFlow.test.js`. |
| **Google Sheets Access** | Web App dijalankan sebagai `USER_DEPLOYING` (`appsscript.json`); Spreadsheet tidak dibagikan ke karyawan; `SPREADSHEET_ID` disimpan di `ScriptProperties`. | **Lulus** | Terverifikasi pada `AppConfig.gs` & `appsscript.json`. |
| **Input Validation & XSS** | `ValidationMiddleware.gs` memeriksa UUID v4 & batas panjang. Template PDF `attendance-report-print.html` memakai auto-escaping `<?= ... ?>`; frontend memakai `UI.escapeHtml(...)`. | **Lulus** | Diperiksa menyeluruh di `src/frontend/` & `src/templates/`. |
| **CSRF & Transport** | Panggilan `google.script.run` berasal dari origin `HtmlService` + token sesi eksplisit di payload dari `sessionStorage` (`XFrameOptionsMode.DEFAULT`). | **Lulus** | Terverifikasi pada `Code.gs` & `api-client.js.html`. |
| **Request Tampering & Multi-Office** | Waktu absensi mutlak dari server (`DateUtil.now()`); jarak dihitung ulang dengan Haversine di backend; deteksi *clock drift* & akurasi 0m dicatat sebagai anomali; penguncian kantor tugas (`ALLOW_ANY_ACTIVE_OFFICE_CHECKIN = false`). | **Lulus** | Diuji di `scaleAndSecurity.test.js`. |
| **Duplicate Transactions & Concurrency** | `LockUtil.withScriptLock()` pada semua penulisan Sheet + `idempotencyKey` di `CacheService` untuk Check-In, Check-Out, Leave, dan Correction + rollback file Drive jika insert Sheet gagal. | **Lulus** | Diuji idempotency & double check-in di `backendFlow.test.js`. |
| **Data Leakage & CSV Injection** | `UserRepository.sanitize` menyaring `password_hash`/`salt`; `AuditService` menyensor field sensitif (`[REDACTED]`); `ReportService.exportCsv` mengamankan awalan `=`, `+`, `-`, `@`. | **Lulus** | Diuji sanitasi formula CSV di `scaleAndSecurity.test.js`. |
| **Retensi, Backup & Monitoring** | `DataLifecycleService.gs` menyediakan `runScheduledBackup` (Drive `/Backups`), `runDataRetentionArchive` (Drive `/Archives`), dan `getSystemHealth` (monitoring 10 juta sel). | **Lulus** | Diuji lengkap di `scaleAndSecurity.test.js`. |

---

## 2. Temuan Selama Audit & Perbaikan yang Telah Diterapkan

1. **[CRITICAL BUG — DIPERBAIKI] Pemotongan UUID v4 pada `UuidUtil.generate()`:**
   - *Temuan:* `raw.substr(15, 3) + '8' + raw.substr(19)` menimpa karakter tanda hubung indeks ke-18 sehingga gagal lolos validasi RFC 4122 (`UuidUtil.isValid`).
   - *Perbaikan:* Diperbaiki menjadi `raw.slice(0, 14) + '4' + raw.slice(15, 19) + '8' + raw.slice(20)` dan terverifikasi lulus pada seluruh 13 pengujian.
2. **[SECURITY GAP — DIPERBAIKI] Bypass Penugasan Kantor Multi-Office pada Check-In:**
   - *Temuan:* Parameter `payload.officeId` sebelumnya dapat diarahkan ke kantor lain selain kantor tugas karyawan.
   - *Perbaikan:* Ditambahkan kebijakan `ALLOW_ANY_ACTIVE_OFFICE_CHECKIN` (default `false`) di `AttendanceService.checkIn` yang menolak check-in lintas kantor dengan `403 FORBIDDEN` serta mencatat `OFFICE_ASSIGNMENT_MISMATCH` ke `AuditLogs`.
3. **[GOVERNANCE GAP — DIPERBAIKI] Persetujuan Izin/Koreksi Milik Sendiri oleh Admin:**
   - *Temuan:* Admin dapat menyetujui pengajuan miliknya sendiri meskipun terdapat Admin lain yang aktif.
   - *Perbaikan:* `LeaveService.reviewAdmin` dan `CorrectionService.reviewAdmin` kini menolak *self-review* (`403 FORBIDDEN`) selama masih ada Administrator aktif lain.
4. **[FUNCTIONAL GAP — DIPERBAIKI] Kelengkapan Endpoint `admin.attendance.upsertManual`, Ekspor PDF, dan Retensi:**
   - *Perbaikan:* Mengimplementasikan `AttendanceService.upsertManualAdmin`, `ReportService.exportCsv` & `ReportService.exportPdf` (`HtmlService` → `application/pdf`), serta `DataLifecycleService`.

---

## 3. Hasil Pengujian Terakhir (`npm test`)
- **Total Suite:** 3 suite (`utils.test.js`, `backendFlow.test.js`, `scaleAndSecurity.test.js`)
- **Total Kasus Uji:** 13 test — **13 Lulus, 0 Gagal** (eksekusi dalam ~1.1 detik pada runtime mock GAS V8, termasuk simulasi 150 karyawan batch seeding & 50 check-in berturut-turut).
- **Frontend Check:** 13 blok `<script>` terkompilasi tanpa syntax error, `MockApiEngine` = tidak ada (`false`), tema gelap = tidak ada (`false`).

---

## 4. Syarat Wajib Sebelum Go-Live Production

Sistem **belum boleh** dinyatakan *Go-Live Production* sampai administrator proyek menyelesaikan daftar periksa berikut di lingkungan Google Workspace nyata:
1. Melakukan `clasp login`, `clasp push`, dan mengisi seluruh `ScriptProperties` (`SPREADSHEET_ID`, `DRIVE_ROOT_FOLDER_ID`, `HMAC_SECRET`, `PASSWORD_PEPPER`).
2. Menjalankan `setupDatabaseAndSeed()` dan segera mengganti kata sandi akun `admin@perusahaan.co.id`.
3. Memasang **Time-Driven Trigger** di Google Apps Script untuk `scheduledDailyBackup` (harian) dan `scheduledMonthlyRetention` (bulanan).
4. Menjalankan UAT langsung pada perangkat nyata (Desktop Chrome, Android Chrome, iOS Safari) untuk mengonfirmasi izin GPS perangkat, kamera depan, visualisasi peta Leaflet, serta tampilan responsif di layar fisik (mengingat verifikasi Chrome DevTools otomatis di lingkungan lokal sebelumnya tidak terhubung karena remote debugging Chrome tidak aktif).
