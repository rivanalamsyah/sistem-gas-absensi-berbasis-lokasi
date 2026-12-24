# Arsitektur Sistem — Employee Attendance Management System

> **Versi Dokumen:** 1.0.0  
> **Target Skala:** Perusahaan dengan 50–200 karyawan aktif  
> **Stack Utama:** Google Apps Script (V8 Runtime), Google Sheets, Google Drive, HTML5/CSS3/JavaScript  
> **Pengelolaan Source Code:** Google `clasp` (`rootDir: "src"`)

---

## 1. Ringkasan Eksekutif & Tujuan Arsitektur

**Employee Attendance Management System** adalah aplikasi web responsif berbasis lokasi (*geofencing*) dan swafoto (*selfie*) yang dibangun di atas ekosistem Google Workspace tanpa memerlukan server backend eksternal maupun biaya infrastruktur VM/database tambahan.

Arsitektur dirancang secara khusus untuk mengatasi tiga tantangan klasik implementasi Google Apps Script (GAS) pada skala 50–200 karyawan:

1. **Lonjakan Trafik Jam Masuk/Pulang (*Morning Rush*):** Potensi 50–200 permintaan bersamaan dalam jendela waktu 15–30 menit (pukul 07:45–08:15). Diatasi dengan *batch reading*, *in-memory caching* via `CacheService`, serta penggunaan `LockService` berdurasi minimal hanya pada saat mutasi baris.
2. **Keamanan & Pemisahan Hak Akses (*Zero-Trust Frontend*):** Pengguna tidak pernah diberikan akses langsung ke Google Sheets maupun folder Google Drive penyimpanan foto. Web App dijalankan dengan `executeAs: "USER_DEPLOYING"` dan autentikasi tingkat aplikasi berbasis token sesi sehingga karyawan tidak dapat memanipulasi data mentah maupun melewati validasi geofencing.
3. **Kesiapan Pengembangan Jangka Panjang (*Maintainability*):** Pemisahan tegas antara *Controller/Router*, *Middleware*, *Service Layer* (aturan bisnis), *Repository Layer* (akses data Google Sheets), *Utilities*, dan *Frontend* modular, serta dukungan pengujian lokal menggunakan Jest dan *GAS service mocks*.

---

## 2. Arsitektur Tingkat Tinggi (High-Level Architecture)

```mermaid
flowchart TB
    subgraph Client["Perangkat Pengguna (Smartphone & Desktop Browser)"]
        UI["HTML5 / CSS3 / Vanilla JS\nResponsive SPA Shell"]
        GEO["HTML5 Geolocation API\n(Latitude, Longitude, Accuracy)"]
        CAM["MediaDevices Camera API\n(Canvas JPEG Compression 40-90 KB)"]
    end

    subgraph GAS["Google Apps Script (V8 Runtime - executeAs: USER_DEPLOYING)"]
        ENTRY["Entry Point (Code.gs)\ndoGet() & apiDispatch(action, payload, token)"]
        MW["Middleware Pipeline\n1. RateLimitMiddleware\n2. AuthMiddleware\n3. RbacMiddleware\n4. ValidationMiddleware"]
        SVC["Service Layer\nAuth, Attendance, Geo, Leave,\nCorrection, Schedule, Report, Audit"]
        REPO["Repository Layer\nBaseRepository + 15 Entity Repositories\n(Batch I/O + LockService + CacheService)"]
        TPL["Templates Layer\nHTML Partials & Export Templates"]
    end

    subgraph Storage["Google Workspace Storage & Platform Services"]
        CACHE["CacheService\n(Master Data & Session Cache)"]
        PROPS["PropertiesService\n(Secrets, IDs, Pepper Key)"]
        SHEETS[("Google Sheets\n15 Normalized Tables\n(UUID Primary Keys)")]
        DRIVE[("Google Drive\n/AttendanceSelfies/YYYY/MM/DD/\n& Lampiran Izin/Koreksi")]
    end

    UI -->|"google.script.run"| ENTRY
    GEO --> UI
    CAM --> UI
    ENTRY --> TPL
    ENTRY --> MW
    MW --> SVC
    SVC --> REPO
    SVC --> DRIVE
    MW --> CACHE
    SVC --> PROPS
    REPO --> CACHE
    REPO --> SHEETS
```

---

## 3. Keputusan Arsitektur Utama (Architecture Decision Records Ringkas)

### 3.1 Model Deployment Web App (`USER_DEPLOYING` + `ANYONE_ANONYMOUS`)
- **`executeAs: "USER_DEPLOYING"`**: Seluruh eksekusi backend berjalan menggunakan otoritas akun pemilik/service deployment. Karyawan **tidak perlu** diberi izin *View/Edit* pada Google Sheets maupun folder Google Drive.
- **`access: "ANYONE_ANONYMOUS"` + Autentikasi Aplikasi**: Menghindari kegagalan klasik `Session.getActiveUser()` dan konflik *multi-account Google login* pada peramban smartphone (Chrome/Safari mobile). Identitas pengguna diverifikasi sepenuhnya oleh `AuthService` melalui token sesi kriptografis yang dikelola backend.

### 3.2 Arsitektur Berlapis (Layered Modular Monolith di GAS)
Karena seluruh berkas `.gs` di Google Apps Script berbagi *global scope* V8 yang sama, struktur folder lokal dikelompokkan berdasarkan tanggung jawab logis menggunakan konvensi namespace/class yang konsisten:

| Lapisan | Direktori | Tanggung Jawab | Aturan Ketergantungan |
| :--- | :--- | :--- | :--- |
| **Transport / Entry** | `src/Code.gs` | Menangani `doGet(e)`, `include()`, dan satu pintu RPC `apiDispatch(request)` | Hanya memanggil `Middleware` dan `Router/Controllers` |
| **Middleware** | `src/backend/middleware/` | Autentikasi sesi, otorisasi RBAC (`ADMIN`/`EMPLOYEE`), *rate limiting*, sanitasi & validasi input | Boleh mengakses `CacheService`, `AuthService`, `AuditService` |
| **Business Services** | `src/backend/services/` | Logika bisnis murni: kalkulasi keterlambatan, validasi geofence Haversine, alur persetujuan cuti/koreksi | Memanggil `Repositories`, `Utils`, dan `DriveService`; dilarang memanggil `SpreadsheetApp` langsung |
| **Repositories** | `src/backend/repositories/` | Abstraksi CRUD Google Sheets, *batch read/write*, pemetaan header-ke-objek, manajemen *cache* & *lock* | Satu-satunya lapisan yang boleh berinteraksi dengan `SpreadsheetApp` |
| **Configuration** | `src/backend/config/` | Konstanta aplikasi, pemetaan skema kolom sheet, pembaca `ScriptProperties` | Tidak bergantung pada lapisan lain |
| **Utilities** | `src/backend/utils/` | UUID v4 generator, HMAC/PBKDF2 hashing, Haversine distance, konversi tanggal zona waktu, wrapper `LockService` | Fungsi murni (*pure/stateless*) yang mudah diuji unit |
| **Templates** | `src/templates/` | Template HTML cetak laporan, rekap absensi, dan template notifikasi sistem | Dipakai oleh `ReportService` / `NotificationService` |
| **Frontend** | `src/frontend/` | Halaman responsif, komponen UI, CSS3 mobile-first, client state & pemanggilan `google.script.run` | Tidak boleh memuat logika bisnis sensitif atau rahasia |

---

## 4. Batasan Kuota GAS & Strategi Performa (50–200 Karyawan)

| Sumber Daya GAS | Batas Platform (Estimasi Kuota Workspace/Consumer) | Profil Beban 200 Karyawan | Strategi Mitigasi Arsitektur |
| :--- | :--- | :--- | :--- |
| **Eksekusi Bersamaan** | Maks. 30 eksekusi simultan per skrip | ~5–12 request simultan saat jam masuk | Eksekusi ditargetkan < 3 detik; hindari polling frontend agresif |
| **Waktu Eksekusi Skrip** | Maks. 6 menit per eksekusi | Check-in ~2–4 dtk; Laporan ~5–15 dtk | *Batch read* `getDataRange().getValues()` 1x per tabel, bukan baca per sel |
| **Write Concurrency** | Risiko *race condition* pada `appendRow` | 2+ karyawan check-in di detik yang sama | `LockService.getScriptLock().waitLock(10000)` hanya membungkus fase penulisan sheet setelah upload Drive selesai |
| **Ukuran Cache** | Maks. 100 KB per entri `CacheService`, TTL maks. 6 jam | Tabel master (`Offices`, `Shifts`, `Roles`, `Permissions`, `Settings`) < 20 KB | Caching otomatis pada `BaseRepository` untuk tabel master + invalidasi cache saat Admin mengubah data |
| **Kapasitas Google Sheets** | Maks. 10 juta sel per spreadsheet | 200 karyawan × 260 hari = ~52.000 baris/tahun (~1,4 juta sel/tahun pada `Attendance`) | Strategi arsip tahunan untuk `Attendance` dan kuartalan untuk `AuditLogs` ke Spreadsheet arsip |
| **Payload `google.script.run`** | Disarankan < 5 MB per panggilan | Foto kamera HD smartphone bisa 3–8 MB | Kompresi paksa di browser via `<canvas>` (maks. lebar `640px`, JPEG quality `0.7`, hasil ~40–90 KB) |

---

## 5. Struktur Direktori Proyek Modular

```text
sistem-gas-absensi-berbasis-lokasi/
├── .clasp.json.example             # Template konfigurasi clasp (scriptId & rootDir)
├── .claspignore                    # Mengecualikan docs/, tests/, node_modules/ saat clasp push
├── .gitignore                      # Mengecualikan .clasp.json, node_modules/, coverage/, .env
├── package.json                    # Tooling lokal: Jest, ESLint, script clasp push/pull/test
├── README.md                       # Ringkasan proyek & indeks dokumentasi
├── docs/                           # Dokumentasi teknis berbahasa Indonesia
│   ├── SYSTEM_ARCHITECTURE.md
│   ├── DATABASE_DESIGN.md
│   ├── USER_ROLES.md
│   ├── API_DOCUMENTATION.md
│   ├── SECURITY.md
│   ├── DEVELOPMENT_GUIDE.md
│   └── IMPLEMENTATION_PLAN.md
├── src/                            # Root directory yang di-push ke GAS oleh clasp
│   ├── appsscript.json             # Manifest GAS (timeZone: Asia/Jakarta, V8, webapp config)
│   ├── Code.gs                     # Entry point: doGet, include, apiDispatch
│   ├── backend/
│   │   ├── config/
│   │   │   ├── AppConfig.gs        # Konstanta global & akses ScriptProperties
│   │   │   └── SheetSchema.gs      # Definisi nama sheet & urutan kolom kanonik
│   │   ├── middleware/
│   │   │   ├── AuthMiddleware.gs   # Validasi token sesi dari CacheService
│   │   │   ├── RbacMiddleware.gs   # Penegakan izin ADMIN vs EMPLOYEE
│   │   │   ├── RateLimitMiddleware.gs # Perlindungan brute-force login & spam request
│   │   │   └── ValidationMiddleware.gs # Validasi tipe data, panjang string, UUID format
│   │   ├── repositories/
│   │   │   ├── BaseRepository.gs   # Operasi generik batch read, findById, insert, update, lock
│   │   │   ├── UserRepository.gs
│   │   │   ├── EmployeeRepository.gs
│   │   │   ├── RoleRepository.gs
│   │   │   ├── PermissionRepository.gs
│   │   │   ├── RolePermissionRepository.gs
│   │   │   ├── DepartmentRepository.gs
│   │   │   ├── OfficeRepository.gs
│   │   │   ├── ShiftRepository.gs
│   │   │   ├── ScheduleRepository.gs
│   │   │   ├── AttendanceRepository.gs
│   │   │   ├── LeaveRequestRepository.gs
│   │   │   ├── HolidayRepository.gs
│   │   │   ├── AttendanceCorrectionRepository.gs
│   │   │   ├── AuditLogRepository.gs
│   │   │   └── SettingRepository.gs
│   │   ├── services/
│   │   │   ├── AuthService.gs      # Login, logout, ganti password, manajemen sesi
│   │   │   ├── AttendanceService.gs # Check-in, check-out, riwayat, status harian
│   │   │   ├── GeoService.gs       # Validasi koordinat, Haversine, toleransi akurasi
│   │   │   ├── DriveStorageService.gs # Penyimpanan foto selfie & lampiran terstruktur
│   │   │   ├── EmployeeService.gs  # CRUD karyawan & pembuatan akun awal
│   │   │   ├── OrganizationService.gs # Departemen, kantor/geofence, hari libur
│   │   │   ├── ShiftScheduleService.gs # Master shift & generator/CRUD jadwal kerja
│   │   │   ├── LeaveService.gs     # Pengajuan izin/cuti & alur persetujuan Admin
│   │   │   ├── CorrectionService.gs # Pengajuan koreksi absensi & sinkronisasi ke Attendance
│   │   │   ├── ReportService.gs    # Rekap bulanan, ekspor CSV/HTML cetak
│   │   │   ├── SettingService.gs   # Konfigurasi operasional & invalidasi cache
│   │   │   └── AuditService.gs     # Pencatatan log audit terstandar
│   │   └── utils/
│   │       ├── UuidUtil.gs         # Generator & validator UUID v4
│   │       ├── CryptoUtil.gs       # Salted iterative SHA-256 & HMAC token signing
│   │       ├── DateUtil.gs         # Helper Asia/Jakarta, selisih menit, format ISO
│   │       ├── GeoUtil.gs          # Rumus Haversine murni (meter)
│   │       ├── LockUtil.gs         # Wrapper LockService dengan retry & timeout aman
│   │       ├── CacheUtil.gs        # Wrapper CacheService + chunking/JSON serialization
│   │       └── ResponseUtil.gs     # Envelope respon standar { success, data, error, meta }
│   ├── frontend/
│   │   ├── index.html              # Shell utama aplikasi web responsif
│   │   ├── pages/
│   │   │   ├── login.html
│   │   │   ├── employee-dashboard.html
│   │   │   ├── employee-history.html
│   │   │   ├── employee-requests.html
│   │   │   ├── admin-dashboard.html
│   │   │   ├── admin-employees.html
│   │   │   ├── admin-offices.html
│   │   │   ├── admin-shifts-schedules.html
│   │   │   ├── admin-approvals.html
│   │   │   ├── admin-reports.html
│   │   │   └── admin-settings.html
│   │   ├── components/
│   │   │   ├── header.html
│   │   │   ├── nav-mobile.html     # Bottom navigation bar untuk smartphone
│   │   │   ├── nav-desktop.html    # Sidebar untuk desktop
│   │   │   ├── camera-capture.html # Komponen kamera selfie live
│   │   │   └── modal-toast.html
│   │   ├── styles/
│   │   │   ├── tokens.css.html     # Design tokens (warna, spasi, tipografi)
│   │   │   ├── base.css.html       # Reset, layout grid responsif, utilitas
│   │   │   └── components.css.html # Kartu, tombol, badge status, tabel mobile-card
│   │   └── scripts/
│   │       ├── api-client.js.html  # Wrapper Promise untuk google.script.run + token injection
│   │       ├── state.js.html       # State store klien (user, role, activeRoute)
│   │       ├── geo-camera.js.html  # Geolocation promise + Canvas selfie compression
│   │       ├── router.js.html      # Navigasi tampilan berbasis role
│   │       ├── employee-views.js.html
│   │       └── admin-views.js.html
│   └── templates/
│       ├── attendance-report-print.html # Template laporan siap cetak / PDF
│       └── notification-email.html      # Template notifikasi email (opsional)
└── tests/
    ├── mocks/                      # Mock global GAS API untuk eksekusi Node.js/Jest
    ├── fixtures/                   # Data dummy konsisten sesuai skema 15 sheet
    ├── unit/                       # Pengujian logika bisnis, Haversine, validasi, RBAC
    └── integration/                # Pengujian skenario end-to-end berbasis mock repository
```

---

## 6. Alur Bisnis Utama (Core Business Flows)

### 6.1 Alur Check-In Berbasis Lokasi & Swafoto
```mermaid
sequenceDiagram
    actor Emp as Karyawan (Browser)
    participant API as Code.gs + Middleware
    participant Att as AttendanceService
    participant Geo as GeoService
    participant Drv as DriveStorageService
    participant DB as Sheets (LockService)

    Emp->>Emp: Ambil GPS (High Accuracy) & Foto Kamera (Kompresi Canvas)
    Emp->>API: apiDispatch("attendance.checkIn", {officeId, lat, lng, accuracy, photoBase64}, token)
    API->>API: AuthMiddleware & RbacMiddleware ("attendance:checkin")
    API->>Att: processCheckIn(sessionUser, payload)
    Att->>Att: Cek apakah sudah check-in hari ini & cek status karyawan ACTIVE
    Att->>Att: Tentukan jadwal kerja hari ini (Schedules -> fallback default_shift & default_office)
    Att->>Geo: validateLocation(lat, lng, accuracy, office)
    Geo-->>Att: { distanceMeters, isWithinRadius } (Tolak jika di luar radius atau akurasi > threshold)
    Att->>Drv: uploadSelfie(photoBase64, employeeCode, "CHECKIN", attendanceUuid)
    Drv-->>Att: { fileId, fileUrl }
    Att->>DB: Acquire ScriptLock -> Insert row Attendance + Write AuditLogs -> Release Lock
    Note over Att,DB: Jika insert Sheet gagal, rollback hapus file selfie di Drive
    DB-->>API: Attendance Record
    API-->>Emp: { success: true, data: { attendanceId, status, lateMinutes, distanceMeters } }
```

### 6.2 Alur Check-Out
1. Karyawan melakukan *capture* GPS dan selfie pulang.
2. Backend memverifikasi catatan `Attendance` aktif milik karyawan untuk hari kerja berjalan (termasuk dukungan *overnight shift* yang dimulai pada tanggal `H-1`).
3. Backend memvalidasi belum ada `checkout_time` pada record tersebut.
4. Backend menghitung ulang jarak GPS terhadap kantor, mengunggah foto check-out ke Drive, lalu dalam `ScriptLock` memperbarui `checkout_time` (timestamp server), `checkout_lat/lng/distance`, `work_duration_minutes`, dan `early_leave_minutes` (jika pulang sebelum `end_time - early_checkout_tolerance_minutes`).

### 6.3 Alur Pengajuan Izin/Cuti (`LeaveRequests`)
1. Karyawan mengajukan izin/cuti (`leave_type`, `start_date`, `end_date`, `reason`, lampiran opsional seperti surat dokter).
2. Backend memvalidasi tanggal valid (`end_date >= start_date`), tidak tumpang tindih dengan pengajuan `PENDING`/`APPROVED` lain, serta menghitung `total_days` dengan mengecualikan hari libur di tabel `Holidays` dan hari libur jadwal.
3. Status awal selalu ditetapkan `PENDING` oleh server (mengabaikan nilai status apa pun dari klien).
4. Admin meninjau daftar pengajuan `PENDING`, lalu memilih `APPROVE` atau `REJECT` beserta catatan.
5. Jika `APPROVE`, sistem memperbarui status `LeaveRequests`, mencatat `AuditLogs`, dan menandai/membuat status `ON_LEAVE` pada tanggal terkait agar tidak dihitung alpha.

### 6.4 Alur Koreksi Absensi (`AttendanceCorrections`)
1. Karyawan mengajukan koreksi untuk kasus lupa check-in, lupa check-out, penyesuaian jam, atau kendala lokasi GPS.
2. Backend memvalidasi `target_date` tidak melebihi batas hari pengajuan mundur (diatur pada `Settings`, misalnya maks. 7 hari ke belakang).
3. Admin meninjau detail koreksi, bukti lampiran, dan log absensi eksisting.
4. Jika `APPROVED`: dalam satu blok `ScriptLock`, backend memperbarui status `AttendanceCorrections` menjadi `APPROVED` **dan** memperbarui (atau membuat jika belum ada) baris `Attendance` terkait dengan status `CORRECTED` serta menyimpan nilai sebelum/sesudah ke `AuditLogs`.

---

## 7. Arsitektur Antarmuka Responsif (Mobile & Desktop)

- **Mobile-First (< 768px):**
  - *Bottom Navigation Bar* tetap di bagian bawah layar dengan maksimal 4 menu utama bagi Employee (`Beranda`, `Absen`, `Riwayat`, `Pengajuan`) dan menu ringkas bagi Admin.
  - Tombol aksi Check-In/Check-Out berukuran besar (*thumb-friendly*, min. tinggi `48px`) dengan umpan balik visual status GPS, jarak ke kantor, dan pratinjau kamera depan langsung.
  - Tabel data diubah otomatis menjadi tata letak *card list* agar tidak memerlukan *horizontal scroll* di layar smartphone.
- **Desktop (>= 768px):**
  - *Collapsible Sidebar* di sisi kiri, *top bar* status pengguna/waktu server, serta *multi-column dashboard* dan tabel penuh dengan filter, pencarian, dan tombol ekspor laporan bagi Admin.
- **Keamanan Tampilan Berbasis Role:**
  - Server hanya merender fragmen halaman sesuai `role` sesi aktif, atau endpoint data Admin menolak seluruh permintaan dari role `EMPLOYEE` dengan kode `403 FORBIDDEN`.

---

## 8. Strategi Kesiapan Jangka Panjang

1. **Abstraksi Repositori:** Bila suatu saat perusahaan berkembang melebihi 500+ karyawan dan bermigrasi dari Google Sheets ke Cloud SQL / Firestore / Supabase, hanya implementasi di `src/backend/repositories/` yang perlu diganti tanpa mengubah *Service Layer* maupun kontrak API.
2. **Skema Berbasis Header:** `BaseRepository` membaca baris header secara dinamis dan memetakan kolom berdasarkan nama, sehingga penambahan kolom baru pada sheet di masa depan tidak langsung merusak indeks array statis.
3. **Arsip Periodik Terjadwal:** Disiapkan *time-driven trigger* bulanan/tahunan untuk memindahkan data historis `Attendance` (> 1 tahun) dan `AuditLogs` (> 3 bulan) ke Google Spreadsheet arsip guna menjaga latensi baca tetap di bawah 2 detik.
