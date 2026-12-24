# Rancangan Database Google Sheets — Employee Attendance Management System

> **Versi Dokumen:** 1.0.0  
> **DBMS:** Google Sheets (Operasional) + Google Drive (Penyimpanan Binary/Foto)  
> **Standar Primary Key:** UUID v4 (36 karakter, format RFC 4122, contoh: `550e8400-e29b-41d4-a716-446655440000`)  
> **Standar Waktu:** ISO-8601 dengan offset zona waktu (`2026-12-25T08:05:12+07:00`) dan tanggal `YYYY-MM-DD`

---

## 1. Prinsip Perancangan Database di Google Sheets

Meskipun Google Sheets bukanlah RDBMS native, sistem ini menerapkan disiplin skema relasional untuk menjamin integritas data bagi 50–200 karyawan:

1. **UUID sebagai Primary Identifier (`id`):** Seluruh tabel wajib memiliki kolom `id` di kolom A berisi UUID v4 yang dibangkitkan di backend (`UuidUtil.generate()`). Tidak menggunakan nomor baris (*row number*) sebagai referensi karena nomor baris dapat bergeser saat pengarsipan atau pengurutan.
2. **Pemisahan Tanggung Jawab (*Separation of Concerns*):** Akun login (`Users`) dipisahkan dari profil kepegawaian (`Employees`); master konfigurasi dipisahkan dari data transaksional harian.
3. **Validasi Referensial & Bisnis di Backend:** Karena Google Sheets tidak mengeksekusi *foreign key constraint* otomatis, seluruh `Service` dan `Repository` wajib memvalidasi keberadaan FK sebelum insert/update serta mencegah penghapusan fisik (*hard delete*) pada entitas yang masih direferensikan (gunakan *soft delete* via `deleted_at` atau `is_active = FALSE`).
4. **Data Validation Tingkat Sheet (Lapisan Tambahan):** Selain validasi backend, saat inisialisasi spreadsheet, kolom enum dan tipe tanggal diberi Google Sheets `DataValidation` rule sebagai pengaman visual bagi administrator spreadsheet.
5. **Kolom Audit Standar:** Setiap tabel transaksional dan master menyertakan `created_at` dan `updated_at` (ISO-8601).

---

## 2. Entity Relationship Diagram (ERD)

```mermaid
erDiagram
    Roles ||--o{ Users : "has role"
    Roles ||--o{ RolePermissions : "maps"
    Permissions ||--o{ RolePermissions : "granted via"
    Employees ||--o| Users : "has account"
    Departments ||--o{ Employees : "contains"
    Offices ||--o{ Employees : "default office"
    Shifts ||--o{ Employees : "default shift"
    Employees ||--o{ Schedules : "assigned"
    Shifts ||--o{ Schedules : "uses"
    Offices ||--o{ Schedules : "located at"
    Employees ||--o{ Attendance : "records"
    Schedules ||--o{ Attendance : "linked to"
    Offices ||--o{ Attendance : "checked in at"
    Shifts ||--o{ Attendance : "evaluated against"
    Employees ||--o{ LeaveRequests : "submits"
    Users ||--o{ LeaveRequests : "reviews"
    Offices ||--o{ Holidays : "optional scope"
    Employees ||--o{ AttendanceCorrections : "requests"
    Attendance ||--o{ AttendanceCorrections : "corrects"
    Users ||--o{ AttendanceCorrections : "reviews"
    Users ||--o{ AuditLogs : "performs"
    Users ||--o{ Settings : "updates"
```

---

## 3. Daftar Lengkap Sheet (15 Tabel Terstruktur)

Sistem mencakup **14 tabel wajib** ditambah **1 tabel penghubung RBAC (`RolePermissions`)** agar relasi *many-to-many* antara `Roles` dan `Permissions` ternormalisasi bersih (3NF):

| No | Nama Sheet | Kategori | Estimasi Pertumbuhan/Tahun (200 Karyawan) | Strategi Cache |
| :-: | :--- | :--- | :--- | :--- |
| 1 | `Users` | Autentikasi & Akses | ~200–250 baris | Cache per lookup singkat / no bulk client cache |
| 2 | `Employees` | Master SDM | ~200–250 baris | Cache 15 menit (invalidasi saat mutasi) |
| 3 | `Roles` | RBAC Master | 2 baris (`ADMIN`, `EMPLOYEE`) | Cache 6 jam |
| 4 | `Permissions` | RBAC Master | ~25–35 baris | Cache 6 jam |
| 5 | `RolePermissions` | RBAC Relasi (M:N) | ~35–45 baris | Cache 6 jam |
| 6 | `Departments` | Master Organisasi | ~10–25 baris | Cache 1 jam |
| 7 | `Offices` | Master Geofencing | ~1–15 baris | Cache 1 jam |
| 8 | `Shifts` | Master Jam Kerja | ~3–10 baris | Cache 1 jam |
| 9 | `Schedules` | Perencanaan Kerja | ~5.000–52.000 baris (jika harian) | Tidak di-cache penuh; query per rentang tanggal |
| 10 | `Attendance` | Transaksi Harian | ~52.000 baris/tahun | Tidak di-cache penuh; arsip tahunan |
| 11 | `LeaveRequests` | Transaksi Pengajuan | ~1.000–3.000 baris/tahun | Tidak di-cache penuh |
| 12 | `Holidays` | Kalender Libur | ~15–30 baris/tahun | Cache 6 jam |
| 13 | `AttendanceCorrections` | Transaksi Koreksi | ~500–2.000 baris/tahun | Tidak di-cache penuh |
| 14 | `AuditLogs` | Keamanan & Kepatuhan | ~60.000–120.000 baris/tahun | Append-only; arsip kuartalan |
| 15 | `Settings` | Konfigurasi Operasional | ~20–40 baris | Cache 1 jam (invalidasi saat update) |

---

## 4. Spesifikasi Skema Setiap Sheet

### 4.1 `Users`
Menyimpan kredensial autentikasi aplikasi dan status keamanan akun.

| Kolom | Tipe Data | Wajib | Unik | Relasi / Validasi | Keterangan |
| :--- | :--- | :---: | :---: | :--- | :--- |
| `id` | String (UUID) | Ya | Ya | PK | Identifier unik akun pengguna |
| `employee_id` | String (UUID) | Ya | Ya | FK → `Employees.id` | Relasi 1-to-1 ke profil karyawan |
| `role_id` | String (UUID) | Ya | Tidak | FK → `Roles.id` | Hanya boleh mengarah ke `ADMIN` atau `EMPLOYEE` |
| `username` | String | Ya | Ya | Lowercase email/NIP, 3–100 char | Identitas login (disarankan email kerja) |
| `password_hash` | String | Ya | Tidak | Hex/Base64 hasil PBKDF2/iterated SHA-256 | Tidak pernah dikirim ke frontend |
| `password_salt` | String | Ya | Tidak | 32 char random hex per user | Salt unik per akun |
| `status` | Enum String | Ya | Tidak | `ACTIVE`, `LOCKED`, `INACTIVE` | Status akses login |
| `failed_login_attempts` | Integer | Ya | Tidak | Default `0`, >= 0 | Counter proteksi brute-force |
| `locked_until` | String (ISO-8601) | Tidak | Tidak | Nullable | Waktu pembukaan kunci otomatis |
| `must_change_password` | Boolean | Ya | Tidak | `TRUE` / `FALSE` | Paksa ganti sandi saat login perdana |
| `last_login_at` | String (ISO-8601) | Tidak | Tidak | Nullable | Jejak login sukses terakhir |
| `created_at` | String (ISO-8601) | Ya | Tidak | Server timestamp | Waktu pembuatan |
| `updated_at` | String (ISO-8601) | Ya | Tidak | Server timestamp | Waktu pembaruan terakhir |
| `deleted_at` | String (ISO-8601) | Tidak | Tidak | Nullable | Soft delete |

---

### 4.2 `Employees`
Menyimpan data master kepegawaian.

| Kolom | Tipe Data | Wajib | Unik | Relasi / Validasi | Keterangan |
| :--- | :--- | :---: | :---: | :--- | :--- |
| `id` | String (UUID) | Ya | Ya | PK | Identifier unik karyawan |
| `employee_code` | String | Ya | Ya | Alfanumerik/strip, maks 30 char | Nomor Induk Karyawan (contoh: `EMP-001`) |
| `full_name` | String | Ya | Tidak | 2–120 char | Nama lengkap karyawan |
| `email` | String | Ya | Ya | Format email valid | Email operasional/notifikasi |
| `phone` | String | Tidak | Tidak | Format E.164 / lokal | Nomor HP/WhatsApp |
| `department_id` | String (UUID) | Ya | Tidak | FK → `Departments.id` | Departemen penempatan |
| `default_office_id` | String (UUID) | Ya | Tidak | FK → `Offices.id` | Kantor utama jika tidak ada override jadwal |
| `default_shift_id` | String (UUID) | Ya | Tidak | FK → `Shifts.id` | Shift standar jika tidak ada override jadwal |
| `job_title` | String | Ya | Tidak | 2–100 char | Jabatan |
| `employment_status` | Enum String | Ya | Tidak | `ACTIVE`, `PROBATION`, `SUSPENDED`, `RESIGNED` | Hanya `ACTIVE`/`PROBATION` yang boleh check-in |
| `join_date` | String (`YYYY-MM-DD`) | Ya | Tidak | Tanggal valid | Tanggal bergabung |
| `created_at` | String (ISO-8601) | Ya | Tidak | Server timestamp | Waktu pembuatan |
| `updated_at` | String (ISO-8601) | Ya | Tidak | Server timestamp | Waktu pembaruan |
| `deleted_at` | String (ISO-8601) | Tidak | Tidak | Nullable | Soft delete |

---

### 4.3 `Roles`
Master role sistem yang dibatasi **hanya dua role**: `ADMIN` dan `EMPLOYEE`.

| Kolom | Tipe Data | Wajib | Unik | Relasi / Validasi | Keterangan |
| :--- | :--- | :---: | :---: | :--- | :--- |
| `id` | String (UUID) | Ya | Ya | PK | Identifier role |
| `code` | Enum String | Ya | Ya | `ADMIN`, `EMPLOYEE` | Kode kanonik yang diperiksa middleware |
| `name` | String | Ya | Ya | 2–50 char | Nama tampilan (`Administrator`, `Karyawan`) |
| `description` | String | Tidak | Tidak | Maks 255 char | Penjelasan kewenangan |
| `is_system` | Boolean | Ya | Tidak | `TRUE` | Mencegah penghapusan role bawaan |
| `is_active` | Boolean | Ya | Tidak | `TRUE` / `FALSE` | Status aktif role |
| `created_at` | String (ISO-8601) | Ya | Tidak | Server timestamp | Waktu pembuatan |
| `updated_at` | String (ISO-8601) | Ya | Tidak | Server timestamp | Waktu pembaruan |

---

### 4.4 `Permissions`
Katalog izin granular berbasis `module:action`.

| Kolom | Tipe Data | Wajib | Unik | Relasi / Validasi | Keterangan |
| :--- | :--- | :---: | :---: | :--- | :--- |
| `id` | String (UUID) | Ya | Ya | PK | Identifier permission |
| `code` | String | Ya | Ya | Format `domain:action` | Contoh: `attendance:checkin`, `admin:offices:write` |
| `module` | String | Ya | Tidak | Nama modul | Contoh: `attendance`, `employees`, `settings` |
| `action` | String | Ya | Tidak | `read`, `write`, `approve`, dll. | Jenis aksi |
| `description` | String | Ya | Tidak | Maks 255 char | Deskripsi hak akses |
| `created_at` | String (ISO-8601) | Ya | Tidak | Server timestamp | Waktu pembuatan |

---

### 4.5 `RolePermissions`
Tabel relasi *many-to-many* antara `Roles` dan `Permissions`.

| Kolom | Tipe Data | Wajib | Unik | Relasi / Validasi | Keterangan |
| :--- | :--- | :---: | :---: | :--- | :--- |
| `id` | String (UUID) | Ya | Ya | PK | Identifier pemetaan |
| `role_id` | String (UUID) | Ya | Tidak | FK → `Roles.id` | Pasangan `(role_id, permission_id)` wajib unik |
| `permission_id` | String (UUID) | Ya | Tidak | FK → `Permissions.id` | Referensi ke izin spesifik |
| `created_at` | String (ISO-8601) | Ya | Tidak | Server timestamp | Waktu penetapan izin |

---

### 4.6 `Departments`
Master unit kerja / departemen.

| Kolom | Tipe Data | Wajib | Unik | Relasi / Validasi | Keterangan |
| :--- | :--- | :---: | :---: | :--- | :--- |
| `id` | String (UUID) | Ya | Ya | PK | Identifier departemen |
| `code` | String | Ya | Ya | Huruf kapital/angka, maks 20 char | Contoh: `ENG`, `HRD`, `FIN` |
| `name` | String | Ya | Ya | 2–100 char | Nama departemen |
| `head_employee_id` | String (UUID) | Tidak | Tidak | Nullable FK → `Employees.id` | Atasan/kepala unit (informasional) |
| `description` | String | Tidak | Tidak | Maks 255 char | Keterangan unit |
| `is_active` | Boolean | Ya | Tidak | `TRUE` / `FALSE` | Status aktif |
| `created_at` | String (ISO-8601) | Ya | Tidak | Server timestamp | Waktu pembuatan |
| `updated_at` | String (ISO-8601) | Ya | Tidak | Server timestamp | Waktu pembaruan |

---

### 4.7 `Offices`
Master lokasi kantor dan parameter geofencing GPS.

| Kolom | Tipe Data | Wajib | Unik | Relasi / Validasi | Keterangan |
| :--- | :--- | :---: | :---: | :--- | :--- |
| `id` | String (UUID) | Ya | Ya | PK | Identifier kantor |
| `code` | String | Ya | Ya | Maks 20 char | Kode lokasi (contoh: `HQ-JKT`) |
| `name` | String | Ya | Tidak | 2–100 char | Nama lokasi kantor/cabang |
| `address` | String | Ya | Tidak | Maks 300 char | Alamat fisik |
| `latitude` | Number (Float) | Ya | Tidak | `-90.0` s.d. `90.0` | Koordinat lintang pusat geofence |
| `longitude` | Number (Float) | Ya | Tidak | `-180.0` s.d. `180.0` | Koordinat bujur pusat geofence |
| `radius_meters` | Integer | Ya | Tidak | `10` s.d. `5000` | Radius validasi check-in/out dalam meter |
| `timezone` | String | Ya | Tidak | IANA TZ (default `Asia/Jakarta`) | Zona waktu lokal kantor |
| `is_active` | Boolean | Ya | Tidak | `TRUE` / `FALSE` | Hanya kantor aktif yang dapat dipilih |
| `created_at` | String (ISO-8601) | Ya | Tidak | Server timestamp | Waktu pembuatan |
| `updated_at` | String (ISO-8601) | Ya | Tidak | Server timestamp | Waktu pembaruan |

---

### 4.8 `Shifts`
Master definisi jam kerja dan toleransi keterlambatan.

| Kolom | Tipe Data | Wajib | Unik | Relasi / Validasi | Keterangan |
| :--- | :--- | :---: | :---: | :--- | :--- |
| `id` | String (UUID) | Ya | Ya | PK | Identifier shift |
| `code` | String | Ya | Ya | Maks 20 char | Contoh: `SHIFT-PAGI`, `SHIFT-MALAM` |
| `name` | String | Ya | Tidak | 2–80 char | Nama shift |
| `start_time` | String (`HH:mm`) | Ya | Tidak | Format 24 jam `00:00`–`23:59` | Jam masuk baku |
| `end_time` | String (`HH:mm`) | Ya | Tidak | Format 24 jam `00:00`–`23:59` | Jam pulang baku |
| `is_overnight` | Boolean | Ya | Tidak | `TRUE` / `FALSE` | `TRUE` jika `end_time < start_time` (lintas hari) |
| `grace_period_minutes` | Integer | Ya | Tidak | `0`–`120` | Toleransi telat sebelum dihitung `LATE` |
| `early_checkout_tolerance_minutes` | Integer | Ya | Tidak | `0`–`120` | Toleransi pulang awal |
| `break_duration_minutes` | Integer | Ya | Tidak | `0`–`180` | Durasi istirahat standar |
| `is_active` | Boolean | Ya | Tidak | `TRUE` / `FALSE` | Status aktif shift |
| `created_at` | String (ISO-8601) | Ya | Tidak | Server timestamp | Waktu pembuatan |
| `updated_at` | String (ISO-8601) | Ya | Tidak | Server timestamp | Waktu pembaruan |

---

### 4.9 `Schedules`
Penjadwalan kerja karyawan per tanggal untuk mengatasi rotasi shift atau penugasan lokasi sementara. Jika karyawan tidak memiliki baris di `Schedules` pada tanggal tertentu, sistem memakai `default_office_id` dan `default_shift_id` pada `Employees` (kecuali hari libur / akhir pekan sesuai kebijakan).

| Kolom | Tipe Data | Wajib | Unik | Relasi / Validasi | Keterangan |
| :--- | :--- | :---: | :---: | :--- | :--- |
| `id` | String (UUID) | Ya | Ya | PK | Identifier jadwal |
| `employee_id` | String (UUID) | Ya | Tidak | FK → `Employees.id` | Unik bersama `work_date` |
| `shift_id` | String (UUID) | Ya | Tidak | FK → `Shifts.id` | Shift yang ditugaskan |
| `office_id` | String (UUID) | Ya | Tidak | FK → `Offices.id` | Kantor penugasan pada tanggal tsb |
| `work_date` | String (`YYYY-MM-DD`) | Ya | Tidak | Tanggal valid | Tanggal kerja efektif |
| `schedule_type` | Enum String | Ya | Tidak | `REGULAR`, `OVERTIME`, `HOLIDAY_WORK`, `WFH` | Jenis jadwal |
| `is_day_off` | Boolean | Ya | Tidak | `TRUE` / `FALSE` | Penanda hari libur terjadwal karyawan |
| `notes` | String | Tidak | Tidak | Maks 255 char | Catatan penjadwalan |
| `created_by` | String (UUID) | Ya | Tidak | FK → `Users.id` | Admin pembuat jadwal |
| `created_at` | String (ISO-8601) | Ya | Tidak | Server timestamp | Waktu pembuatan |
| `updated_at` | String (ISO-8601) | Ya | Tidak | Server timestamp | Waktu pembaruan |

---

### 4.10 `Attendance`
Tabel transaksional utama pencatatan check-in dan check-out harian.

| Kolom | Tipe Data | Wajib | Unik | Relasi / Validasi | Keterangan |
| :--- | :--- | :---: | :---: | :--- | :--- |
| `id` | String (UUID) | Ya | Ya | PK | Identifier absensi |
| `employee_id` | String (UUID) | Ya | Tidak | FK → `Employees.id` | Unik bersama `attendance_date` (1 record/hari kerja) |
| `schedule_id` | String (UUID) | Tidak | Tidak | Nullable FK → `Schedules.id` | Terisi jika mengacu jadwal eksplisit |
| `office_id` | String (UUID) | Ya | Tidak | FK → `Offices.id` | Kantor referensi validasi lokasi |
| `shift_id` | String (UUID) | Ya | Tidak | FK → `Shifts.id` | Shift referensi perhitungan telat |
| `attendance_date` | String (`YYYY-MM-DD`) | Ya | Tidak | Tanggal shift dimulai | Tanggal operasional absensi |
| `checkin_time` | String (ISO-8601) | Tidak | Tidak | Server timestamp | Waktu check-in otoritatif dari server |
| `checkin_lat` | Number (Float) | Tidak | Tidak | `-90` s.d. `90` | Latitude saat check-in |
| `checkin_lng` | Number (Float) | Tidak | Tidak | `-180` s.d. `180` | Longitude saat check-in |
| `checkin_accuracy_m` | Number (Float) | Tidak | Tidak | >= 0 | Akurasi GPS klien dalam meter |
| `checkin_distance_m` | Number (Float) | Tidak | Tidak | >= 0 | Jarak Haversine ke kantor (meter) |
| `checkin_photo_file_id` | String | Tidak | Tidak | Google Drive File ID | ID file foto selfie masuk di Drive |
| `checkin_photo_url` | String | Tidak | Tidak | URL pratinjau Drive/proxy | Referensi foto masuk |
| `checkout_time` | String (ISO-8601) | Tidak | Tidak | Server timestamp | Waktu check-out otoritatif dari server |
| `checkout_lat` | Number (Float) | Tidak | Tidak | `-90` s.d. `90` | Latitude saat check-out |
| `checkout_lng` | Number (Float) | Tidak | Tidak | `-180` s.d. `180` | Longitude saat check-out |
| `checkout_accuracy_m` | Number (Float) | Tidak | Tidak | >= 0 | Akurasi GPS saat pulang |
| `checkout_distance_m` | Number (Float) | Tidak | Tidak | >= 0 | Jarak Haversine ke kantor saat pulang |
| `checkout_photo_file_id` | String | Tidak | Tidak | Google Drive File ID | ID file foto selfie pulang di Drive |
| `checkout_photo_url` | String | Tidak | Tidak | URL pratinjau Drive/proxy | Referensi foto pulang |
| `status` | Enum String | Ya | Tidak | `PRESENT`, `LATE`, `HALF_DAY`, `ABSENT`, `ON_LEAVE`, `CORRECTED` | Status kehadiran |
| `late_minutes` | Integer | Ya | Tidak | >= 0 | Menit keterlambatan setelah *grace period* |
| `early_leave_minutes` | Integer | Ya | Tidak | >= 0 | Menit pulang lebih awal |
| `work_duration_minutes` | Integer | Ya | Tidak | >= 0 | Selisih check-out dan check-in (dikurangi istirahat jika berlaku) |
| `is_outside_radius` | Boolean | Ya | Tidak | `TRUE` / `FALSE` | Flag jika disetujui lewat pengecualian/koreksi |
| `device_info` | String | Tidak | Tidak | Maks 200 char (disanitasi) | Ringkasan User-Agent/platform |
| `notes` | String | Tidak | Tidak | Maks 500 char | Catatan sistem atau hasil koreksi |
| `created_at` | String (ISO-8601) | Ya | Tidak | Server timestamp | Waktu pembuatan |
| `updated_at` | String (ISO-8601) | Ya | Tidak | Server timestamp | Waktu pembaruan |

---

### 4.11 `LeaveRequests`
Menyimpan seluruh pengajuan izin, sakit, dan cuti karyawan.

| Kolom | Tipe Data | Wajib | Unik | Relasi / Validasi | Keterangan |
| :--- | :--- | :---: | :---: | :--- | :--- |
| `id` | String (UUID) | Ya | Ya | PK | Identifier pengajuan |
| `employee_id` | String (UUID) | Ya | Tidak | FK → `Employees.id` | Karyawan pemohon |
| `leave_type` | Enum String | Ya | Tidak | `ANNUAL_LEAVE`, `SICK`, `PERMIT`, `UNPAID` | Jenis ketidakhadiran |
| `start_date` | String (`YYYY-MM-DD`) | Ya | Tidak | Valid date | Tanggal mulai |
| `end_date` | String (`YYYY-MM-DD`) | Ya | Tidak | `>= start_date` | Tanggal selesai |
| `total_days` | Number (Float) | Ya | Tidak | > 0 | Dihitung server (hari kerja efektif) |
| `reason` | String | Ya | Tidak | 5–500 char | Alasan pengajuan |
| `attachment_file_id` | String | Tidak | Tidak | Google Drive File ID | Lampiran surat dokter/pendukung |
| `attachment_url` | String | Tidak | Tidak | URL Drive | Tautan internal file lampiran |
| `status` | Enum String | Ya | Tidak | `PENDING`, `APPROVED`, `REJECTED`, `CANCELLED` | Status alur persetujuan |
| `reviewed_by` | String (UUID) | Tidak | Tidak | Nullable FK → `Users.id` | Admin peninjau |
| `reviewed_at` | String (ISO-8601) | Tidak | Tidak | Nullable | Waktu keputusan Admin |
| `review_notes` | String | Tidak | Tidak | Maks 500 char | Alasan persetujuan/penolakan |
| `created_at` | String (ISO-8601) | Ya | Tidak | Server timestamp | Waktu pengajuan |
| `updated_at` | String (ISO-8601) | Ya | Tidak | Server timestamp | Waktu pembaruan |

---

### 4.12 `Holidays`
Kalender hari libur nasional dan cuti bersama/libur perusahaan.

| Kolom | Tipe Data | Wajib | Unik | Relasi / Validasi | Keterangan |
| :--- | :--- | :---: | :---: | :--- | :--- |
| `id` | String (UUID) | Ya | Ya | PK | Identifier hari libur |
| `holiday_date` | String (`YYYY-MM-DD`) | Ya | Tidak | Tanggal valid | Tanggal libur |
| `name` | String | Ya | Tidak | 2–120 char | Nama hari libur |
| `holiday_type` | Enum String | Ya | Tidak | `NATIONAL`, `COMPANY` | Kategori libur |
| `applies_to_all_offices` | Boolean | Ya | Tidak | `TRUE` / `FALSE` | Berlaku nasional atau cabang tertentu |
| `office_id` | String (UUID) | Tidak | Tidak | Nullable FK → `Offices.id` | Wajib diisi jika `applies_to_all_offices = FALSE` |
| `description` | String | Tidak | Tidak | Maks 255 char | Keterangan tambahan |
| `created_at` | String (ISO-8601) | Ya | Tidak | Server timestamp | Waktu pembuatan |
| `updated_at` | String (ISO-8601) | Ya | Tidak | Server timestamp | Waktu pembaruan |

---

### 4.13 `AttendanceCorrections`
Menyimpan pengajuan koreksi absensi dari karyawan beserta hasil tinjauan Admin.

| Kolom | Tipe Data | Wajib | Unik | Relasi / Validasi | Keterangan |
| :--- | :--- | :---: | :---: | :--- | :--- |
| `id` | String (UUID) | Ya | Ya | PK | Identifier koreksi |
| `attendance_id` | String (UUID) | Tidak | Tidak | Nullable FK → `Attendance.id` | Null jika karyawan lupa check-in sama sekali |
| `employee_id` | String (UUID) | Ya | Tidak | FK → `Employees.id` | Karyawan pemohon |
| `target_date` | String (`YYYY-MM-DD`) | Ya | Tidak | `<= hari ini` | Tanggal absensi yang dikoreksi |
| `correction_type` | Enum String | Ya | Tidak | `MISSED_CHECKIN`, `MISSED_CHECKOUT`, `TIME_ADJUSTMENT`, `LOCATION_ISSUE` | Kategori koreksi |
| `requested_checkin_time` | String (ISO-8601) | Tidak | Tidak | Nullable | Jam masuk yang diajukan |
| `requested_checkout_time` | String (ISO-8601) | Tidak | Tidak | Nullable | Jam pulang yang diajukan |
| `requested_office_id` | String (UUID) | Tidak | Tidak | Nullable FK → `Offices.id` | Kantor referensi koreksi |
| `reason` | String | Ya | Tidak | 5–500 char | Penjelasan alasan koreksi |
| `evidence_file_id` | String | Tidak | Tidak | Google Drive File ID | Bukti pendukung (screenshot error/surat tugas) |
| `status` | Enum String | Ya | Tidak | `PENDING`, `APPROVED`, `REJECTED`, `CANCELLED` | Status persetujuan |
| `reviewed_by` | String (UUID) | Tidak | Tidak | Nullable FK → `Users.id` | Admin peninjau |
| `reviewed_at` | String (ISO-8601) | Tidak | Tidak | Nullable | Waktu keputusan Admin |
| `review_notes` | String | Tidak | Tidak | Maks 500 char | Catatan keputusan |
| `created_at` | String (ISO-8601) | Ya | Tidak | Server timestamp | Waktu pengajuan |
| `updated_at` | String (ISO-8601) | Ya | Tidak | Server timestamp | Waktu pembaruan |

---

### 4.14 `AuditLogs`
Catatan *append-only* untuk seluruh peristiwa keamanan dan mutasi data penting.

| Kolom | Tipe Data | Wajib | Unik | Relasi / Validasi | Keterangan |
| :--- | :--- | :---: | :---: | :--- | :--- |
| `id` | String (UUID) | Ya | Ya | PK | Identifier log |
| `timestamp` | String (ISO-8601) | Ya | Tidak | Server timestamp | Waktu kejadian |
| `actor_user_id` | String (UUID) | Tidak | Tidak | Nullable FK → `Users.id` | Null jika login gagal sebelum teridentifikasi |
| `actor_role` | String | Ya | Tidak | `ADMIN`, `EMPLOYEE`, `ANONYMOUS`, `SYSTEM` | Peran saat aksi dijalankan |
| `action` | String | Ya | Tidak | Upper snake case | Contoh: `AUTH_LOGIN_SUCCESS`, `ATTENDANCE_CHECKIN`, `OFFICE_UPDATE` |
| `entity_type` | String | Ya | Tidak | Nama entitas/sheet | Contoh: `Attendance`, `Offices`, `Users` |
| `entity_id` | String | Tidak | Tidak | UUID entitas terkait | ID baris yang terdampak |
| `before_json` | String (JSON) | Tidak | Tidak | Data tersanitasi (tanpa password/token) | State sebelum perubahan |
| `after_json` | String (JSON) | Tidak | Tidak | Data tersanitasi | State sesudah perubahan |
| `status` | Enum String | Ya | Tidak | `SUCCESS`, `FAILURE`, `DENIED` | Hasil eksekusi aksi |
| `client_meta` | String | Tidak | Tidak | Ringkasan device/UA | Informasi konteks perangkat |
| `correlation_id` | String (UUID) | Ya | Tidak | Request trace ID | ID pelacakan satu eksekusi API |

---

### 4.15 `Settings`
Konfigurasi bisnis operasional sistem (non-rahasia). **Rahasia sistem** (`HMAC_SECRET`, `PEPPER_KEY`, `SPREADSHEET_ID`, `DRIVE_ROOT_FOLDER_ID`) tidak disimpan di sheet ini melainkan di `PropertiesService.getScriptProperties()`.

| Kolom | Tipe Data | Wajib | Unik | Relasi / Validasi | Keterangan |
| :--- | :--- | :---: | :---: | :--- | :--- |
| `id` | String (UUID) | Ya | Ya | PK | Identifier setting |
| `key` | String | Ya | Ya | Upper snake case | Kunci konfigurasi |
| `value` | String | Ya | Tidak | Sesuai `value_type` | Nilai konfigurasi |
| `value_type` | Enum String | Ya | Tidak | `STRING`, `NUMBER`, `BOOLEAN`, `JSON` | Tipe untuk parsing otomatis |
| `category` | Enum String | Ya | Tidak | `GENERAL`, `ATTENDANCE`, `SECURITY`, `STORAGE` | Pengelompokan pada halaman Admin Settings |
| `description` | String | Ya | Tidak | Maks 255 char | Penjelasan fungsi parameter |
| `updated_by` | String (UUID) | Tidak | Tidak | Nullable FK → `Users.id` | Admin terakhir yang mengubah |
| `updated_at` | String (ISO-8601) | Ya | Tidak | Server timestamp | Waktu pembaruan |

#### Daftar Kunci Awal (`Settings` Seed Keys)
- `COMPANY_NAME`: Nama perusahaan (tampil di UI & laporan)
- `DEFAULT_TIMEZONE`: `Asia/Jakarta`
- `MAX_GPS_ACCURACY_METERS`: `100` (tolak titik GPS jika akurasi > 100 meter)
- `SELFIE_REQUIRED_CHECKIN`: `true`
- `SELFIE_REQUIRED_CHECKOUT`: `true`
- `MAX_CORRECTION_LOOKBACK_DAYS`: `7`
- `SESSION_TTL_MINUTES`: `480` (8 jam)
- `MAX_FAILED_LOGIN_ATTEMPTS`: `5`
- `ACCOUNT_LOCK_DURATION_MINUTES`: `15`
- `WORK_DAYS_DEFAULT`: `[1,2,3,4,5]` (Senin–Jumat)

---

## 5. Penyimpanan Google Drive (`DriveStorageService`)

Foto selfie dan lampiran izin/koreksi tidak disimpan dalam sel Spreadsheet, melainkan pada struktur folder Google Drive terisolasi:

```text
/AttendanceSystemStorage/             (ID disimpan di ScriptProperties: DRIVE_ROOT_FOLDER_ID)
├── Selfies/
│   └── YYYY/
│       └── MM/
│           └── DD/
│               └── <employee_code>_<CHECKIN|CHECKOUT>_<attendance_uuid>.jpg
├── LeaveAttachments/
│   └── YYYY/
│       └── MM/
│           └── <employee_code>_<leave_uuid>.<ext>
└── CorrectionEvidences/
    └── YYYY/
        └── MM/
            └── <employee_code>_<correction_uuid>.<ext>
```

- **Izin Sharing Drive:** File **tidak** disetel ke *Anyone with the link*; hanya pemilik deployment yang memiliki akses langsung. Pengambilan pratinjau gambar oleh Admin atau pemilik foto dilakukan melalui endpoint backend terotorisasi (`files.getPreview`) yang memvalidasi token dan kepemilikan/role sebelum mengembalikan data gambar aman (*base64 data URI* terotorisasi).
