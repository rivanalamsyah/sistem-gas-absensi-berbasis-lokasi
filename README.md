# Nusantara Presence — Employee Attendance Management System

Sistem Manajemen Kehadiran Karyawan berbasis web responsif (*desktop, tablet, dan smartphone*) dengan validasi lokasi GPS (*geofencing*) dan verifikasi swafoto (*selfie*) kamera depan, dirancang untuk perusahaan skala **50–200 karyawan**.

Aplikasi menggunakan arsitektur terpisah (*decoupled*) antara **Firebase Hosting** sebagai antarmuka web di domain khusus perusahaan (misalnya `https://absensi.namadomain.com` dengan HTTPS, SSL otomatis, dan CDN global) dan **Google Apps Script (GAS)** sebagai backend API, **Google Sheets** sebagai basis data operasional relasional (15 tabel), serta **Google Drive** sebagai penyimpanan foto selfie privat.

---

## Daftar Isi

1. [Identitas, Tujuan & Status Implementasi](#1-identitas-tujuan--status-implementasi)
2. [Fitur Utama & Alur Kerja Absensi](#2-fitur-utama--alur-kerja-absensi)
3. [Pembagian Hak Akses (2 Role: Admin & Employee)](#3-pembagian-hak-akses-2-role-admin--employee)
4. [Arsitektur Sistem & Pola Komunikasi](#4-arsitektur-sistem--pola-komunikasi)
5. [Teknologi & Perangkat yang Digunakan](#5-teknologi--perangkat-yang-digunakan)
6. [Struktur Direktori & Fungsi Berkas Penting](#6-struktur-direktori--fungsi-berkas-penting)
7. [Modul Aplikasi (Frontend, Gateway & Backend)](#7-modul-aplikasi-frontend-gateway--backend)
8. [Skema Database (15 Sheet Google Sheets) & Google Drive](#8-skema-database-15-sheet-google-sheets--google-drive)
9. [Keamanan, Autentikasi, Validasi GPS & Selfie](#9-keamanan-autentikasi-validasi-gps--selfie)
10. [Panduan Instalasi & Konfigurasi dari Awal](#10-panduan-instalasi--konfigurasi-dari-awal)
11. [Konfigurasi Wajib Sebelum Digunakan Perusahaan](#11-konfigurasi-wajib-sebelum-digunakan-perusahaan)
12. [Pengembangan Lokal, Build, Pengujian & Pembaruan Versi](#12-pengembangan-lokal-build-pengujian--pembaruan-versi)
13. [Backup, Retensi Arsip & Pemulihan Data](#13-backup-retensi-arsip--pemulihan-data)
14. [Troubleshooting Masalah Umum](#14-troubleshooting-masalah-umum)
15. [Keterbatasan Teknis & Rekomendasi Pengembangan](#15-keterbatasan-teknis--rekomendasi-pengembangan)
16. [Indeks Dokumentasi Teknis (`docs/`)](#16-indeks-dokumentasi-teknis-docs)

---

## 1. Identitas, Tujuan & Status Implementasi

- **Nama Proyek:** `sistem-gas-absensi-berbasis-lokasi` (**Nusantara Presence**)
- **Versi:** `1.1.0`
- **Tujuan:** Menyediakan sistem pencatatan kehadiran karyawan yang akurat, aman, mudah diakses dari ponsel maupun desktop tanpa biaya infrastruktur server basis data terpisah, serta memiliki jejak audit (*audit trail*) lengkap untuk kebutuhan HR dan kepatuhan internal.

### Status Implementasi Aktual

| Komponen / Kapabilitas | Status Aktual | Keterangan |
| :--- | :---: | :--- |
| Frontend Responsif Light Mode Only (`frontend/public/`) | **Selesai** | 16+ halaman lengkap untuk desktop, tablet, dan smartphone; tanpa dark mode dan tanpa data mock. |
| Backend Core GAS (`backend/src/` `doGet`/`doPost`) | **Selesai** | Seluruh 49 endpoint RPC, autentikasi, RBAC, geofencing, Drive privat, laporan, audit, backup & restore telah diimplementasikan. |
| Cloud Function API Gateway (`gateway/index.js`) | **Selesai (Opsional)** | Mem-proxy `/api/**` ke GAS agar URL GAS tersembunyi, mengunci CORS custom domain, dan memverifikasi Firebase ID Token (memerlukan Firebase Blaze plan). |
| Integrasi Firebase Authentication di UI Login | **Opsional / Perlu Aktivasi Manual** | Backend (`AuthService.loginWithVerifiedFirebase`) dan `gateway/index.js` (`verifyIdToken`) sudah siap; UI frontend saat ini memakai form login internal email+sandi (`auth.login`) dan perlu pemasangan Firebase Client SDK (`ApiClient.setFirebaseTokenProvider`) jika ingin memakai login Firebase Auth. |
| Uji Otomatis Lokal (`npm test`) | **Lulus (17/17)** | Diuji pada simulasi runtime GAS V8 + mock Spreadsheet/Drive/Cache/Lock & simulasi 150 karyawan. |
| Provisioning & Deploy Live (`clasp`, `firebase`, Custom Domain) | **Perlu Konfigurasi Manual** | Memerlukan akun Google (`clasp login`), project ID Firebase target, `ScriptProperties`, dan verifikasi DNS domain perusahaan sebelum Go-Live Production. |
| Notifikasi Email Otomatis (`MailApp`) | **Belum Tersedia** | Disiapkan sebagai pengembangan lanjutan setelah Go-Live inti. |

---

## 2. Fitur Utama & Alur Kerja Absensi

### 2.1 Fitur Utama
1. **Absensi Berbasis GPS & Swafoto Kamera Depan:** Validasi izin lokasi, akurasi GPS, perhitungan jarak Haversine terhadap koordinat kantor, pratinjau peta Leaflet (dengan fallback SVG geometris), pengambilan foto kamera depan terkompresi, dan dialog konfirmasi sebelum pengiriman.
2. **Dukungan Multi-Office & Kebijakan Penugasan Kantor:** Pengelolaan banyak lokasi kantor dengan koordinat dan radius masing-masing (10–5000 meter), serta pengaturan ketat apakah karyawan hanya boleh absen di kantor tugasnya (`ALLOW_ANY_ACTIVE_OFFICE_CHECKIN = false`) atau di kantor aktif mana saja.
3. **Manajemen Karyawan, Departemen, Shift & Jadwal Kerja:** Pengelolaan master karyawan, pembuatan akun otomatis dengan kata sandi sementara 1x tampil, shift reguler maupun lintas hari (*overnight*), toleransi keterlambatan (*grace period*), toleransi pulang awal, penjadwalan massal (*bulk assign*), dan kalender hari libur nasional/perusahaan.
4. **Pengajuan Izin/Cuti & Koreksi Absensi:** Alur pengajuan mandiri karyawan (Cuti Tahunan, Sakit, Izin Khusus, Izin Tanpa Upah; serta koreksi Lupa Check-In/Out, Penyesuaian Jam, Kendala GPS) beserta persetujuan Admin yang otomatis menyinkronkan status ke data kehadiran.
5. **Dashboard Analytics, Laporan & Ekspor CSV/PDF:** Grafik tren kehadiran 7/14 hari, laporan periode Harian, Mingguan, Bulanan, dan Rentang Kustom dengan filter nama/NIK, departemen, kantor, dan status, serta ekspor Excel-compatible CSV dan PDF native Google Apps Script.
6. **Audit Logs, Monitoring Kuota, Backup & Pemulihan Data:** Pencatatan *append-only* seluruh aksi sensitif, monitoring pemakaian sel terhadap batas 10 juta sel Google Sheets, backup berkala ke Google Drive, arsip retensi data lama, dan pemulihan (*restore*) dari snapshot backup.

### 2.2 Alur Kerja Absensi Masuk (Check-In) & Pulang (Check-Out)

```mermaid
sequenceDiagram
    actor Emp as Karyawan (Browser HTTPS)
    participant FE as Frontend (Firebase Hosting)
    participant API as Gateway / GAS doPost
    participant Geo as GeoService & Settings
    participant Drv as Google Drive (Private)
    participant DB as Google Sheets (ScriptLock)

    Emp->>FE: Buka halaman Absensi (Check-In / Check-Out)
    FE->>Emp: Minta izin Geolocation API & Kamera Depan
    Emp-->>FE: Latitude, Longitude, Akurasi (m) + Foto Selfie JPEG (Canvas <= 550 KB)
    FE->>Emp: Tampilkan peta geofence, jarak & dialog konfirmasi
    Emp->>FE: Konfirmasi kirim (+ idempotencyKey unik)
    FE->>API: POST { action, token, payload }
    API->>API: RateLimit -> AuthMiddleware -> RbacMiddleware -> ValidationMiddleware
    API->>Geo: Hitung ulang jarak Haversine & cek MAX_GPS_ACCURACY_METERS
    Geo-->>API: Valid / Tolak (OUTSIDE_GEOFENCE / GPS_LOW_ACCURACY) + flag anomali
    API->>Drv: Simpan foto selfie privat (/Selfies/YYYY/MM/DD/) -> File ID
    API->>DB: Acquire ScriptLock -> Cek double check-in / idempotency -> Simpan Attendance (jam server WIB) + AuditLogs
    Note over API,Drv: Jika tulis Sheet gagal/LOCK_TIMEOUT, file selfie di Drive otomatis di-trash (rollback)
    API-->>FE: Respon sukses + status (PRESENT / LATE / workDurationMinutes)
```

---

## 3. Pembagian Hak Akses (2 Role: Admin & Employee)

Sistem **secara ketat hanya memiliki dua role**: `ADMIN` dan `EMPLOYEE`. Tidak ada role perantara lain. Seluruh pemeriksaan peran dan kepemilikan data ditegakkan di backend (`RbacMiddleware.gs` dan Service Layer), **tidak pernah** mempercayai parameter role atau `employeeId` yang dikirim frontend.

| Area Fungsional | `EMPLOYEE` (Karyawan) | `ADMIN` (Administrator) |
| :--- | :--- | :--- |
| **Dashboard** | Dashboard pribadi (status hari ini, jadwal, jam kerja, 5 riwayat terakhir) | Dashboard perusahaan (KPI total karyawan, hadir, telat, alpha, grafik tren, antrean persetujuan) |
| **Absensi Harian** | Check-in & check-out untuk diri sendiri | Melihat seluruh data absensi karyawan, foto selfie, peta koordinat, dan input/koreksi manual |
| **Riwayat & Jadwal** | Melihat riwayat absensi & jadwal kerja 14 hari miliknya sendiri | Mengelola master shift, jadwal massal seluruh karyawan, dan kalender hari libur |
| **Izin/Cuti & Koreksi** | Mengajukan & membatalkan pengajuan miliknya sendiri yang masih `PENDING` | Meninjau (`APPROVE` / `REJECT`) seluruh pengajuan karyawan (dilarang *self-approval* bila ada Admin lain aktif) |
| **Master Organisasi** | Hanya membaca kantor penugasan dan kalender libur | CRUD penuh Karyawan, Departemen, Lokasi Kantor & Radius Geofence, serta Akun Pengguna |
| **Laporan, Audit & Sistem** | Tidak ada akses (`403 FORBIDDEN`) | Laporan Harian/Mingguan/Bulanan, Ekspor CSV/PDF, Audit Logs, Settings, Kuota, Backup & Restore |

---

## 4. Arsitektur Sistem & Pola Komunikasi

```mermaid
flowchart TB
    User["Pengguna Smartphone & Desktop\nhttps://absensi.namadomain.com"] --> FH["Firebase Hosting\n(SSL/HTTPS Otomatis + CDN + Security Headers)"]

    subgraph Transport["Dua Pilihan Jalur API (Dikonfigurasi di env.js)"]
        M2["Mode 2: GATEWAY (Direkomendasikan — Blaze Plan)\nFirebase Hosting rewrite /api/** -> Cloud Function apiGateway\n- Menyembunyikan URL GAS\n- Mengunci CORS Custom Domain\n- Verifikasi Firebase ID Token (RS256)\n- Suntik GATEWAY_SECRET"]
        M1["Mode 1: GAS_DIRECT (Spark Plan Gratis)\nCORS Simple Request (POST text/plain;charset=utf-8)\nLangsung ke URL GAS Web App (redirect: follow)"]
    end

    FH --> M2
    FH --> M1
    M2 --> GAS["Google Apps Script Backend (backend/src/Code.gs)\ndoPost(e) -> ContentService JSON"]
    M1 --> GAS

    GAS --> Sheets[("Google Sheets\n15 Tabel Relasional (UUID PK)")]
    GAS --> Drive[("Google Drive (Private)\n/Selfies, /LeaveAttachments,\n/Backups, /Archives")]
    GAS --> Cache["CacheService & LockService\n(Master Cache + ScriptLock)"]
```

### Mengapa Tidak Mem-Proxy Langsung via `firebase.json`?
Firebase Hosting `rewrites` tidak mendukung proxy langsung ke URL eksternal seperti `https://script.google.com`. Selain itu, endpoint Google Apps Script Web App tidak menjawab request preflight `OPTIONS` dan merespons dengan **HTTP 302 Redirect** ke `script.googleusercontent.com`. Arsitektur ini mengatasinya secara aman melalui dua mode resmi di atas:
- Gunakan **Mode 2 (`GATEWAY`)** bila organisasi menginginkan URL Google Apps Script tersembunyi sepenuhnya dari browser pengguna, kontrol CORS ketat pada domain custom, atau integrasi Firebase Authentication.
- Gunakan **Mode 1 (`GAS_DIRECT`)** bila ingin berjalan 100% gratis di Firebase Spark Plan (tetap memakai HTTPS custom domain di Firebase Hosting), dengan catatan URL GAS akan terlihat di tab Network browser dan proteksi bertumpu penuh pada token sesi HMAC + rate limiter di GAS.

---

## 5. Teknologi & Perangkat yang Digunakan

| Lapisan | Teknologi / Tool | Versi / Spesifikasi Aktual di Proyek |
| :--- | :--- | :--- |
| **Frontend UI** | HTML5, CSS3, Vanilla JavaScript (ES6+) | Light Mode Only, desain responsif Mobile-First (`frontend/public/`) |
| **Peta Lokasi** | Leaflet JS (`1.9.4`) + OpenStreetMap Tiles | Dilengkapi fallback SVG Radar Geometris otomatis bila CDN offline |
| **Hosting & CDN** | Firebase Hosting (`firebase-tools`) | CLI teruji v`15.30.0`, header keamanan & `Permissions-Policy` |
| **API Gateway (Opsional)** | Firebase Cloud Functions v2 | `firebase-functions ^6.0.0`, `firebase-admin ^13.0.0` (`gateway/package.json`) |
| **Backend Runtime** | Google Apps Script (V8 Runtime) | `timeZone: "Asia/Jakarta"`, `executeAs: "USER_DEPLOYING"` (`appsscript.json`) |
| **Backend CLI** | Google `clasp` (`@google/clasp`) | Teruji v`3.3.0` (`backend/src/` sebagai `rootDir`) |
| **Database & Storage** | Google Sheets & Google Drive | 15 sheet ternormalisasi + folder privat Google Drive |
| **Runtime & Pengujian Lokal** | Node.js & Built-in `node:test` | Node `>= 20.0.0` (teruji pada `v24.15.0`), tanpa dependensi uji eksternal |

---

## 6. Struktur Direktori & Fungsi Berkas Penting

```text
sistem-gas-absensi-berbasis-lokasi/
├── .env.development.example        # Template env frontend development
├── .env.production.example         # Template env frontend production
├── .firebaserc.example             # Template mapping project ID Firebase (dev/prod)
├── .firebaseignore                 # Mengecualikan backend/, docs/, tests/, gateway/ saat deploy hosting
├── .gitignore                      # Memblokir .clasp.json, .firebaserc, .env*, node_modules/
├── firebase.json                   # Konfigurasi Firebase Hosting (Mode 1 Spark / SPA)
├── firebase.gateway.json           # Konfigurasi Firebase Hosting + /api/** Cloud Function (Mode 2 Blaze)
├── package.json                    # Script npm: preview, test, build env, deploy hosting/gateway/backend
├── README.md                       # Dokumentasi utama proyek (berkas ini)
│
├── backend/                        # Proyek Google Apps Script independen
│   ├── .clasp.json.example         # Template scriptId & rootDir ("src")
│   ├── .claspignore                # Mengecualikan .gitkeep & markdown saat clasp push
│   └── src/
│       ├── appsscript.json         # Manifest GAS V8, timezone Asia/Jakarta, webapp config
│       ├── Code.gs                 # Entry point API (doGet, doPost, apiDispatch, trigger helpers)
│       ├── templates/
│       │   └── attendance-report-print.html # Template HTML untuk ekspor PDF laporan
│       └── backend/
│           ├── config/             # AppConfig.gs, SheetSchema.gs, DatabaseSetup.gs
│           ├── middleware/         # RateLimitMiddleware, AuthMiddleware, RbacMiddleware, ValidationMiddleware
│           ├── repositories/       # BaseRepository + 15 domain repositories (Batch I/O + Cache + Lock)
│           ├── services/           # Auth, Attendance, Geo, DriveStorage, Leave, Correction, Master, Report, Audit, DataLifecycle
│           └── utils/              # UuidUtil, CryptoUtil, DateUtil, GeoUtil, LockUtil, CacheUtil, ResponseUtil
│
├── frontend/                       # Aplikasi Web Statis independen (Firebase Hosting)
│   ├── scripts/
│   │   └── build-env.js            # Generator frontend/public/config/env.js dari .env.<env>
│   └── public/
│       ├── index.html              # Shell HTML5 responsif (Sidebar Desktop, Drawer Tablet, Bottom Nav Mobile)
│       ├── config/
│       │   ├── env.example.js      # Contoh konfigurasi runtime
│       │   └── env.js              # Konfigurasi aktif runtime (transportMode & apiEndpoint)
│       ├── styles/                 # tokens.css, layout.css, components.css (Light Mode Only)
│       └── scripts/                # icons.js, ui.js, state.js, geo-camera.js, map-view.js, api-client.js, router.js, views-*.js
│
├── gateway/                        # Firebase Cloud Function v2 API Gateway (opsional Mode 2)
│   ├── package.json                # Dependensi firebase-admin & firebase-functions
│   └── index.js                    # Handler apiGateway: CORS, verifikasi Firebase ID Token, suntik GATEWAY_SECRET
│
├── scripts/
│   └── preview-server.js           # Server HTTP statis lokal untuk preview frontend/public/
│
├── tests/                          # Suite pengujian lokal otomatis (node --test)
│   ├── mocks/gasRuntime.js         # Simulasi runtime GAS V8 (Sheets, Drive, Cache, Lock, Utilities, ContentService)
│   ├── unit/utils.test.js          # Uji unit utilitas kriptografi, UUID, Haversine, pagination
│   └── integration/                # backendFlow.test.js, scaleAndSecurity.test.js (150 karyawan), gatewayAndHttp.test.js
│
└── docs/                           # Dokumentasi teknis mendalam (11 dokumen)
```

---

## 7. Modul Aplikasi (Frontend, Gateway & Backend)

### 7.1 Modul Frontend (`frontend/public/scripts/`)
- **`api-client.js` & `state.js`:** Mengelola token sesi di `sessionStorage`, pembangkitan `idempotencyKey`, timeout `fetch` (25 detik), serta transisi otomatis ke halaman Login bila sesi kedaluwarsa (`UNAUTHORIZED`).
- **`geo-camera.js` & `map-view.js`:** Mengakses HTML5 `Geolocation API` (high accuracy), menghitung pratinjau jarak Haversine, mengakses kamera depan (`getUserMedia` `facingMode: 'user'`), mengompresi foto selfie menjadi JPEG maks. lebar `640px` via `<canvas>`, dan merender peta Leaflet + radius geofence.
- **`router.js` & `ui.js`:** Navigasi berbasis role (`ADMIN` vs `EMPLOYEE`), *mobile bottom navigation* + *bottom sheet drawer*, tabel desktop yang otomatis berubah menjadi *card list* di smartphone, pagination, modal, dialog konfirmasi, toast, skeleton, serta empty/error states.
- **`views-auth.js`, `views-employee.js`, `views-admin-dashboard.js`, `views-admin-master.js`, `views-admin-approvals.js`:** Implementasi lengkap 16+ halaman aplikasi.

### 7.2 Modul Backend (`backend/src/backend/`)
- **Middleware Pipeline:** Setiap panggilan `apiDispatch` berurutan melewati `RateLimitMiddleware` → `AuthMiddleware` → `RbacMiddleware` → `ValidationMiddleware`.
- **Service Layer:** Memisahkan seluruh aturan bisnis dari akses spreadsheet (`AuthService`, `GeoService`, `DriveStorageService`, `AttendanceService`, `LeaveService`, `CorrectionService`, `EmployeeService`, `OrganizationService`, `ShiftScheduleService`, `SettingService`, `ReportService`, `AuditService`, `DataLifecycleService`).
- **Repository Layer:** Seluruh interaksi ke Google Sheets melewati `BaseRepository` menggunakan *batch read* `getRange().getValues()`, pemetaan header dinamis, caching `CacheService` untuk tabel master, dan `LockUtil.withScriptLock()` pada mutasi data.

---

## 8. Skema Database (15 Sheet Google Sheets) & Google Drive

Seluruh sheet menggunakan **UUID v4** sebagai Primary Key (`id`) dan menyimpan referensi antar-tabel via Foreign Key UUID.

| No | Nama Sheet | Fungsi Utama | Relasi / Foreign Key Kunci |
| :-: | :--- | :--- | :--- |
| 1 | `Users` | Akun login, salted password hash, status (`ACTIVE`/`LOCKED`/`INACTIVE`), counter gagal login | `employee_id` → `Employees.id`, `role_id` → `Roles.id` |
| 2 | `Employees` | Profil master karyawan (NIK `employee_code`, nama, kontak, status kerja) | `department_id` → `Departments.id`, `default_office_id` → `Offices.id`, `default_shift_id` → `Shifts.id` |
| 3 | `Roles` | Master role sistem (hanya `ADMIN` dan `EMPLOYEE`) | `id` (PK) |
| 4 | `Permissions` | Katalog 30 izin granular (`module:action`) | `id` (PK) |
| 5 | `RolePermissions` | Pemetaan *many-to-many* antara `Roles` dan `Permissions` | `role_id` → `Roles.id`, `permission_id` → `Permissions.id` |
| 6 | `Departments` | Master unit kerja / departemen | `head_employee_id` → `Employees.id` (opsional) |
| 7 | `Offices` | Lokasi kantor, alamat, koordinat `latitude`/`longitude`, `radius_meters`, `timezone` | `id` (PK) |
| 8 | `Shifts` | Jam masuk/pulang, flag `is_overnight`, toleransi telat, pulang awal, istirahat | `id` (PK) |
| 9 | `Schedules` | Penugasan shift/kantor spesifik per karyawan & tanggal (`work_date`) | `employee_id` → `Employees.id`, `shift_id` → `Shifts.id`, `office_id` → `Offices.id` |
| 10 | `Attendance` | Transaksi check-in/out harian, koordinat, akurasi GPS, jarak, Drive File ID foto, telat, durasi kerja, `anomaly_flags` | `employee_id` → `Employees.id`, `office_id` → `Offices.id`, `shift_id` → `Shifts.id`, `schedule_id` → `Schedules.id` |
| 11 | `LeaveRequests` | Pengajuan Cuti/Sakit/Izin beserta total hari kerja efektif & persetujuan Admin | `employee_id` → `Employees.id`, `reviewed_by` → `Users.id` |
| 12 | `Holidays` | Kalender hari libur nasional/perusahaan (global atau per kantor) | `office_id` → `Offices.id` (jika khusus cabang) |
| 13 | `AttendanceCorrections` | Pengajuan koreksi absensi & jejak peninjauan Admin | `employee_id` → `Employees.id`, `attendance_id` → `Attendance.id`, `requested_office_id` → `Offices.id` |
| 14 | `AuditLogs` | Jejak *append-only* peristiwa login, penolakan akses, dan diff perubahan (`before_json`/`after_json`) | `actor_user_id` → `Users.id` |
| 15 | `Settings` | 12 parameter konfigurasi operasional non-rahasia (`COMPANY_NAME`, `MAX_GPS_ACCURACY_METERS`, retensi, dll.) | `updated_by` → `Users.id` |

### Struktur Penyimpanan Privat Google Drive
Seluruh berkas dibuat dengan izin `DriveApp.Access.PRIVATE` dan `DriveApp.Permission.NONE`:
- `/Selfies/YYYY/MM/DD/<employee_code>_<CHECKIN|CHECKOUT>_<attendance_uuid>.jpg`
- `/LeaveAttachments/YYYY/MM/<employee_code>_<leave_uuid>.<ext>`
- `/Backups/YYYY/MM/Backup_AttendanceDB_YYYY-MM-DD_HHmm`
- `/Archives/YYYY/Archive_<SheetName>_YYYY-MM-DD`

---

## 9. Keamanan, Autentikasi, Validasi GPS & Selfie

1. **Autentikasi & Sesi:**
   - Kata sandi di-hash dengan **500 iterasi HMAC-SHA256** menggunakan `password_salt` unik per user + `PASSWORD_PEPPER` di `ScriptProperties`, dan diverifikasi dengan *constant-time comparison*.
   - Login sukses menerbitkan token bertanda tangan `sessionId.hmacSignature` yang disimpan di `CacheService` (TTL maks. 6 jam / 360 menit). Perubahan role, penguncian akun, atau reset sandi otomatis merevokasi seluruh sesi user tersebut.
   - Percobaan gagal login berulang (`MAX_FAILED_LOGIN_ATTEMPTS`, default `5`) memicu penguncian akun sementara (`ACCOUNT_LOCKED`) selama 15 menit.
2. **Proteksi Endpoint & Anti-IDOR:**
   - Seluruh operasi mandiri karyawan mengambil `employeeId` dari sesi server (`ctx.session.employeeId`), mengabaikan parameter `employeeId` dari klien.
   - Akses foto selfie (`files.getPreview`) memverifikasi bahwa file ID terkait milik karyawan pemohon (untuk `EMPLOYEE`) atau dapat dilihat untuk audit oleh `ADMIN`, lalu mengembalikan gambar dalam bentuk base64 Data URI tanpa pernah membuka link Drive publik.
3. **Validasi GPS & Deteksi Anomali:**
   - Perhitungan jarak Haversine dan perbandingan terhadap `Offices.radius_meters` serta `MAX_GPS_ACCURACY_METERS` **selalu dieksekusi di backend**.
   - Timestamp kehadiran **selalu memakai jam server** (`DateUtil.now()` `Asia/Jakarta`). Selisih antara waktu perangkat klien dan server (> 15 menit) maupun akurasi GPS `0` dicatat ke `anomaly_flags` untuk pemeriksaan Admin, karena GPS browser dan kamera tidak dapat menjamin anti-spoofing 100% di sisi perangkat pengguna.
4. **Keamanan File & Ekspor:**
   - Unggahan foto/lampiran divalidasi MIME type serta **magic bytes biner** (`JPEG`, `PNG`, `PDF`).
   - Ekspor CSV mengamankan sel yang diawali `=`, `+`, `-`, `@`, tab, atau CR agar terhindar dari *Excel formula injection*.
   - Rahasia sistem tidak pernah disimpan di frontend, sheet `Settings`, maupun Git.

---

## 10. Panduan Instalasi & Konfigurasi dari Awal

> **Panduan Cepat Step-by-Step:** Untuk daftar persiapan lengkap dari nol (Firebase, Google Sheets, Drive, `clasp`, `ScriptProperties`, DNS, hingga pengaturan awal di Dashboard Admin), lihat **[CHECKLIST_PERSIAPAN_DAN_SETUP.md](docs/CHECKLIST_PERSIAPAN_DAN_SETUP.md)**.

### 10.1 Prasyarat Perangkat Lunak
- **Node.js `>= 20.0.0`** dan **npm**
- **Google `clasp`** (`npm install -g @google/clasp`) dengan **Google Apps Script API** diaktifkan pada [script.google.com/home/usersettings](https://script.google.com/home/usersettings)
- **Firebase CLI** (`npm install -g firebase-tools`)
- Akun Google (untuk Google Sheets, Google Drive, dan Apps Script) serta project Firebase

### 10.2 Instalasi Dependensi
Root proyek tidak memerlukan instalasi paket npm eksternal untuk menjalankan aplikasi atau pengujian lokal. Apabila Anda memilih **Mode 2 (Cloud Function API Gateway)**, instal dependensi di folder `gateway/`:
```powershell
cd gateway
npm install
cd ..
```

### 10.3 Pengaturan Google Sheets & Google Drive
1. Buat 1 Google Spreadsheet kosong (misal `DB_Attendance_Prod`) dan salin **Spreadsheet ID** dari URL-nya. Setel akses sharing tetap **Restricted / Private** hanya untuk akun pemilik deployment.
2. Buat 1 folder kosong di Google Drive (misal `AttendanceSystemStorage`) dan salin **Folder ID** dari URL-nya. Setel akses sharing tetap **Restricted / Private**.

### 10.4 Konfigurasi & Deployment Backend Google Apps Script
1. Masuk ke folder `backend/`, login `clasp`, buat project GAS, lalu push kode:
   ```powershell
   cd backend
   clasp login
   clasp create --type webapp --title "Nusantara Presence API" --rootDir ./src
   clasp push
   ```
   *(Jangan commit berkas `backend/.clasp.json` yang dihasilkan; berkas ini sudah dikecualikan di `.gitignore`.)*
2. Buka editor GAS (`clasp open-script`) → **Project Settings** → **Script Properties**, lalu tambahkan seluruh properti berikut (gunakan generator acak kriptografis seperti `openssl rand -hex 32`, jangan pakai contoh mentah di bawah):

   | Property Key | Contoh Format / Nilai Aman | Wajib |
   | :--- | :--- | :---: |
   | `SPREADSHEET_ID` | `<ID_GOOGLE_SPREADSHEET_ANDA>` | Ya |
   | `DRIVE_ROOT_FOLDER_ID` | `<ID_FOLDER_GOOGLE_DRIVE_ANDA>` | Ya |
   | `HMAC_SECRET` | `<STRING_ACAK_64_KARAKTER_HEX>` | Ya |
   | `PASSWORD_PEPPER` | `<STRING_ACAK_32_KARAKTER_HEX>` | Ya |
   | `INITIAL_ADMIN_PASSWORD` | `<SANDI_ADMIN_PERDANA_MIN_12_KARAKTER>` | Opsional (hapus setelah seed) |
   | `REQUIRE_GATEWAY_SECRET` | `true` (Mode 2) atau `false` (Mode 1) | Ya |
   | `GATEWAY_SECRET` | `<STRING_ACAK_64_KARAKTER_HEX>` | Wajib jika Mode 2 |
   | `ENV_MODE` | `production` atau `development` | Ya |

3. Di editor GAS, pilih `Code.gs` → jalankan fungsi **`setupDatabaseAndSeed`** satu kali dan setujui izin akses Google Sheets & Drive. Jika `INITIAL_ADMIN_PASSWORD` tidak disetel, salin kata sandi sementara akun `admin@perusahaan.co.id` dari **Execution Log**.
4. Pasang **Time-Driven Triggers** di editor GAS:
   - `scheduledDailyBackup` (harian, pukul `01:00–02:00` WIB)
   - `scheduledMonthlyRetention` (bulanan, tanggal 1 pukul `02:00–03:00` WIB)
5. Deploy Web App GAS: klik **Deploy → New deployment → Web app** dengan **Execute as: `Me` (`USER_DEPLOYING`)** dan **Who has access: `Anyone` (`ANYONE_ANONYMOUS`)**. Salin **Web App URL** (`https://script.google.com/macros/s/<DEPLOYMENT_ID>/exec`).

### 10.5 Konfigurasi Firebase CLI & Deployment Firebase Hosting
1. Login Firebase CLI (`firebase login`) lalu salin template project:
   ```powershell
   Copy-Item .firebaserc.example .firebaserc
   ```
   Isi alias `development` dan `production` di `.firebaserc` dengan Firebase Project ID Anda.
2. Siapkan konfigurasi environment frontend:
   - **Untuk Mode 1 (`GAS_DIRECT`, Spark Plan):** Salin `.env.production.example` menjadi `.env.production`, isi:
     ```env
     APP_ENV=production
     TRANSPORT_MODE=GAS_DIRECT
     API_ENDPOINT=https://script.google.com/macros/s/<DEPLOYMENT_ID>/exec
     REQUEST_TIMEOUT_MS=25000
     ```
     Bangkitkan `env.js` dan deploy Hosting:
     ```powershell
     npm run frontend:env:prod
     firebase use production
     npm run deploy:hosting
     ```
   - **Untuk Mode 2 (`GATEWAY`, Blaze Plan — menyembunyikan URL GAS):** Pastikan `.env.production` memakai `TRANSPORT_MODE=GATEWAY` dan `API_ENDPOINT=/api/dispatch`, bangkitkan `env.js`, atur secrets Cloud Functions, lalu deploy Hosting + Functions:
     ```powershell
     npm run frontend:env:prod
     firebase use production
     firebase functions:secrets:set GAS_WEBAPP_URL
     firebase functions:secrets:set GATEWAY_SECRET
     npm run deploy:gateway
     ```
     *(Tambahkan juga `ALLOWED_ORIGINS=https://absensi.namadomain.com` pada environment Cloud Function `apiGateway` di Google Cloud Console / `.env` fungsi agar CORS terkunci ke custom domain Anda.)*

### 10.6 Pengaturan DNS Custom Domain & Aktivasi HTTPS
1. Di **Firebase Console → Hosting → Add custom domain**, masukkan domain Anda (contoh: `absensi.namadomain.com`).
2. Tambahkan record **`TXT`** verifikasi kepemilikan domain pada penyedia DNS Anda (Cloudflare, Route53, Niagahoster, dll.).
3. Tambahkan record **`A`** (dan `AAAA` jika tersedia) atau **`CNAME`** sesuai petunjuk Firebase Console.
   - *Catatan Cloudflare:* Setel status DNS ke **DNS Only (awan abu-abu)** selama proses verifikasi dan penerbitan sertifikat SSL.
4. Tunggu hingga status domain di Firebase Hosting berubah menjadi **Connected** (HTTPS & SSL otomatis aktif, pengalihan HTTP → HTTPS berjalan otomatis).

---

## 11. Konfigurasi Wajib Sebelum Digunakan Perusahaan

Setelah berhasil login ke dashboard Admin menggunakan akun awal `admin@perusahaan.co.id`, wajib selesaikan langkah berikut sebelum dibuka ke seluruh karyawan:

1. **Ganti Kata Sandi Admin Perdana:** Segera perbarui kata sandi melalui profil/sidebar **Ubah Sandi** (minimal 8 karakter kuat).
2. **Atur Pengaturan Sistem (`Settings`):**
   - `COMPANY_NAME`: Ubah dari default ke nama resmi perusahaan Anda.
   - `MAX_GPS_ACCURACY_METERS`: Default `100` meter (sesuaikan untuk area perkantoran padat gedung tinggi, mis. `100–150`m).
   - `ALLOW_ANY_ACTIVE_OFFICE_CHECKIN`: Default `false` (karyawan hanya bisa absen di kantor tugasnya). Ubah ke `true` jika karyawan mobile boleh absen di cabang mana saja.
   - `MAX_CORRECTION_LOOKBACK_DAYS`: Default `7` hari.
3. **Konfigurasi Departemen, Kantor & Geofence:** Sesuaikan data master di menu **Departemen** dan **Kantor & Geofence** (koordinat `latitude`, `longitude`, dan `radius_meters` akurat untuk setiap lokasi kantor).
4. **Konfigurasi Shift & Hari Libur:** Atur jam kerja, `grace_period_minutes` (toleransi telat), `early_checkout_tolerance_minutes`, dan daftarkan hari libur nasional/cuti bersama perusahaan pada menu **Jadwal & Hari Libur**.
5. **Input Data Karyawan & Akun:** Daftarkan seluruh karyawan pada **Manajemen Karyawan** (tentukan kantor tugas, shift default, dan centang pembuatan akun login), lalu berikan kata sandi sementara 1x tampil kepada masing-masing karyawan.

---

## 12. Pengembangan Lokal, Build, Pengujian & Pembaruan Versi

- **Menjalankan Preview Frontend Lokal:**
  ```powershell
  npm run preview
  ```
  Membuka static server lokal untuk `frontend/public/` di `http://127.0.0.1:4173`.
- **Menyiapkan Config Environment Dev:**
  ```powershell
  npm run frontend:env:dev
  ```
- **Menjalankan Seluruh Uji Otomatis (Unit, Integrasi, Keamanan, Skala 150 Karyawan & Gateway):**
  ```powershell
  npm test
  ```
- **Pembaruan Versi Backend GAS (URL Tetap Sama):**
  ```powershell
  cd backend
  clasp push
  clasp deploy -i <EXISTING_GAS_DEPLOYMENT_ID> --description "v1.1.x"
  ```
- **Pembaruan Versi Frontend / Gateway Firebase:**
  ```powershell
  npm run frontend:env:prod
  npm run deploy:hosting   # atau npm run deploy:gateway untuk Mode 2
  ```

---

## 13. Backup, Retensi Arsip & Pemulihan Data

- **Backup Manual / Terjadwal:** Dapat dipicu dari **Pengaturan Sistem → Backup Spreadsheet** atau otomatis oleh trigger `scheduledDailyBackup`. Salinan privat disimpan di Google Drive `/Backups/YYYY/MM/`, dan backup lebih lama dari `BACKUP_RETENTION_DAYS` (default 30 hari) dibersihkan otomatis.
- **Retensi & Arsip Data Lama:** Dapat dipicu dari **Pengaturan Sistem → Jalankan Retensi Arsip** atau otomatis oleh trigger `scheduledMonthlyRetention`. Memindahkan baris `Attendance` lebih tua dari `ATTENDANCE_RETENTION_DAYS` (365 hari) dan `AuditLogs` lebih tua dari `AUDIT_RETENTION_DAYS` (90 hari) ke Spreadsheet arsip di `/Archives/YYYY/`.
- **Pemulihan Data (*Restore*):** Admin dapat memulihkan seluruh 15 sheet dari ID file backup di Drive melalui endpoint `admin.system.restoreFromBackup` (`{ backupFileId }`). Sistem otomatis membuat snapshot cadangan pra-pemulihan terlebih dahulu, memvalidasi kelengkapan 15 sheet, menimpa data secara atomik dalam `ScriptLock`, lalu membersihkan seluruh cache `CacheService`.

---

## 14. Troubleshooting Masalah Umum

| Gejala / Error | Penyebab Umum | Solusi |
| :--- | :--- | :--- |
| `INVALID_BACKEND_RESPONSE` atau error CORS di browser | Deployment GAS belum disetel ke `Anyone` (`ANYONE_ANONYMOUS`), atau Mode 1 memakai `Content-Type: application/json`, atau `ALLOWED_ORIGINS` Mode 2 belum memuat domain custom. | Pastikan Web App GAS diakses sebagai `Anyone` + `Execute as: Me`. Untuk Mode 1 pastikan `TRANSPORT_MODE=GAS_DIRECT`; untuk Mode 2 pastikan `ALLOWED_ORIGINS` sama persis dengan `https://absensi.namadomain.com`. |
| GPS gagal / `Izin lokasi ditolak` atau kamera tidak muncul | Domain belum berstatus HTTPS, header `Permissions-Policy` memblokir, atau pengguna menolak izin di browser HP. | Pastikan custom domain sudah **Connected (HTTPS)** di Firebase Hosting, periksa `firebase.json` memiliki `Permissions-Policy: geolocation=(self), camera=(self)`, dan aktifkan izin Lokasi & Kamera di pengaturan situs browser. |
| `GPS_LOW_ACCURACY` terus-menerus | Pengguna berada di dalam ruangan beton/basement atau akurasi GPS > `MAX_GPS_ACCURACY_METERS`. | Pindah ke dekat jendela/area terbuka, aktifkan Wi-Fi + High Accuracy Location di ponsel, atau naikkan toleransi `MAX_GPS_ACCURACY_METERS` secara wajar di Settings. |
| `GATEWAY_SECRET_REJECTED` | `REQUIRE_GATEWAY_SECRET=true` di GAS, namun `GATEWAY_SECRET` di `ScriptProperties` tidak sama dengan Secret Manager Cloud Function atau ada yang mengakses URL GAS langsung. | Samakan nilai `GATEWAY_SECRET` di GAS `ScriptProperties` dan Firebase Secret Manager, lalu pastikan `env.js` mengarah ke `/api/dispatch`. |
| `ACCOUNT_LOCKED` saat login | Salah kata sandi sebanyak `MAX_FAILED_LOGIN_ATTEMPTS` (default 5x). | Tunggu 15 menit (auto-unlock saat login benar berikutnya) atau minta Admin mengubah status akun ke `ACTIVE` / mereset sandi di **Manajemen Akun**. |
| Sertifikat SSL Custom Domain tertunda di Firebase | Proxy Cloudflare (awan oranye) aktif saat proses verifikasi Let's Encrypt. | Ubah record DNS menjadi **DNS Only (awan abu-abu)** hingga status di Firebase Hosting menjadi **Connected**. |

---

## 15. Keterbatasan Teknis & Rekomendasi Pengembangan

### Keterbatasan Teknis & Keamanan
1. **Kuota & Konkurensi Google Apps Script:** Maksimal 30 eksekusi simultan dan 6 menit per eksekusi. Pada lonjakan check-in jam masuk 50–200 karyawan, transaksi mutasi dilindungi `LockUtil.withScriptLock()` (timeout tunggu 10 detik) dan `idempotencyKey`.
2. **Batas Kapasitas Google Sheets:** Maksimal 10 juta sel per spreadsheet. Untuk 200 karyawan (~52.000 baris `Attendance`/tahun), fitur arsip tahunan (`runDataRetentionArchive`) dan monitoring kuota di halaman Pengaturan Sistem wajib digunakan.
3. **Keterbatasan Sensor Klien (GPS & Kamera Browser):** Browser tidak dapat memverifikasi keaslian sensor fisik secara mutlak terhadap aplikasi *mock GPS* di tingkat OS. Sistem memitigasinya lewat validasi backend Haversine, ambang batas akurasi, deteksi *clock drift*, pencatatan `anomaly_flags`, dan verifikasi visual foto selfie oleh Admin.
4. **Keterbatasan Firebase Spark vs Blaze Plan:** Custom domain + SSL di Firebase Hosting tersedia pada Spark Plan (gratis), tetapi **Mode 2 Cloud Function API Gateway** memerlukan Blaze Plan (pay-as-you-go).

### Rekomendasi Pengembangan Selanjutnya
- Aktifkan integrasi penuh Firebase Authentication di halaman Login (`frontend/public/scripts/views-auth.js`) + `ApiClient.setFirebaseTokenProvider(...)` bagi perusahaan yang ingin memakai Google Sign-In / SSO di atas Mode 2 Gateway.
- Tambahkan notifikasi email otomatis melalui `MailApp` (memanfaatkan folder `backend/src/templates/`) untuk persetujuan izin/koreksi dan pengingat check-out.
- Apabila jumlah karyawan tumbuh di atas **500+ karyawan**, migrasikan implementasi `backend/src/backend/repositories/` ke Cloud SQL (PostgreSQL) atau Firestore tanpa mengubah kontrak API maupun lapisan frontend.

---

## 16. Indeks Dokumentasi Teknis (`docs/`)

1. [SYSTEM_ARCHITECTURE.md](docs/SYSTEM_ARCHITECTURE.md) — Arsitektur sistem berlapis, strategi kuota GAS, dan alur bisnis utama.
2. [FIREBASE_HOSTING_AND_DOMAIN.md](docs/FIREBASE_HOSTING_AND_DOMAIN.md) — Evaluasi CORS/redirect GAS, Mode 1 vs Mode 2 Gateway, DNS custom domain, dan pengelolaan environment.
3. [DATABASE_DESIGN.md](docs/DATABASE_DESIGN.md) — ERD dan spesifikasi kolom 15 sheet berbasis UUID serta struktur folder Drive.
4. [USER_ROLES.md](docs/USER_ROLES.md) — Kebijakan 2 role (`ADMIN` & `EMPLOYEE`), matriks izin granular, dan aturan isolasi data.
5. [API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md) — Kontrak endpoint RPC `apiDispatch`, format envelope, dan kode error.
6. [SECURITY.md](docs/SECURITY.md) — *Threat model*, manajemen rahasia `ScriptProperties`, kriptografi sandi/sesi, dan pencegahan manipulasi.
7. [SECURITY_AUDIT_REPORT.md](docs/SECURITY_AUDIT_REPORT.md) — Hasil audit keamanan, perbaikan, hasil uji skala 150 karyawan, dan syarat Go-Live.
8. [DEPLOYMENT_GUIDE.md](docs/DEPLOYMENT_GUIDE.md) — Panduan langkah demi langkah deploy `clasp`, `ScriptProperties`, triggers, Firebase Hosting, dan pemulihan backup.
9. [CHECKLIST_PERSIAPAN_DAN_SETUP.md](docs/CHECKLIST_PERSIAPAN_DAN_SETUP.md) — Daftar persiapan lengkap & panduan *step-by-step* dari nol (Firebase, Sheets, Drive, DNS, hingga setting awal aplikasi).
9. [USER_GUIDE.md](docs/USER_GUIDE.md) — Panduan operasional sehari-hari untuk Administrator dan Karyawan.
10. [DEVELOPMENT_GUIDE.md](docs/DEVELOPMENT_GUIDE.md) — Panduan setup developer lokal, konvensi kode GAS V8, dan pengujian mock.
11. [IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md) — Peta jalan pengembangan bertahap Fase 0–7.
