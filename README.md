# Nusantara Presence — Employee Attendance Management System

Aplikasi web manajemen kehadiran karyawan berbasis lokasi (*geofencing* GPS) dan verifikasi swafoto (*selfie*) untuk perusahaan skala **50–200 karyawan**, dibangun di atas Google Apps Script, Google Sheets, Google Drive, serta antarmuka HTML5/CSS3/JavaScript **Light Mode Only** yang responsif untuk desktop, tablet, dan smartphone.

---

## 1. Fitur Utama

- **Tepat Dua Role Terisolasi (`ADMIN` & `EMPLOYEE`):** Penegakan hak akses di setiap endpoint backend melalui `AuthMiddleware` dan `RbacMiddleware` serta pencegahan IDOR.
- **Core Attendance Engine (GPS + Kamera Depan):**
  - Validasi izin lokasi HTML5 Geolocation, akurasi GPS, dan jarak Haversine terhadap radius kantor di backend.
  - Pengambilan swafoto langsung kamera depan dengan kompresi canvas di browser, validasi *magic bytes* biner di server, dan penyimpanan privat di Google Drive (`Access.PRIVATE`).
  - Timestamp otoritatif server (`Asia/Jakarta`), pencegahan check-in ganda, pencegahan check-out tanpa check-in, `idempotencyKey`, dan penguncian transaksi paralel via `LockService`.
- **Dukungan Multi-Office & Penjadwalan Fleksibel:** Manajemen banyak lokasi kantor, penugasan karyawan ke kantor tertentu, kebijakan check-in lintas kantor, shift reguler/lintas hari (*overnight*), toleransi keterlambatan, jadwal massal, serta kalender hari libur.
- **Izin, Cuti & Koreksi Absensi:** Pengajuan mandiri karyawan dengan lampiran opsional, alur persetujuan Admin (disertai pencegahan *self-approval*), dan sinkronisasi otomatis ke data kehadiran.
- **Pelaporan, Analytics & Ekspor CSV/PDF:** Dashboard tren kehadiran, laporan harian/mingguan/bulanan/kustom dengan filter lengkap, ekspor CSV kompatibel Excel (anti *formula injection*), serta ekspor PDF native GAS.
- **Keamanan, Audit Log, Backup & Retensi:** Salted iterative HMAC-SHA256 password hashing, proteksi brute-force, visualisasi peta Leaflet (dengan fallback SVG), audit log *append-only*, monitoring kuota Google Sheets (batas 10 juta sel), backup berkala, arsip retensi data, dan pemulihan backup.

---

## 2. Tech Stack

- **Frontend Hosting:** Firebase Hosting (HTTPS, SSL otomatis, CDN global, custom domain `absensi.namadomain.com`), HTML5, CSS3 (Light Mode Only), Vanilla JavaScript, Leaflet Map
- **API Gateway (Opsional Blaze Plan):** Firebase Cloud Functions v2 (`gateway/index.js`) untuk menyembunyikan URL GAS, mengunci CORS custom domain, dan verifikasi Firebase Auth ID Token
- **Backend Core:** Google Apps Script (V8 Runtime, `doPost(e)` + `ContentService` JSON)
- **Database Operasional:** Google Sheets (15 tabel ternormalisasi dengan UUID v4 PK)
- **Penyimpanan Media & Backup:** Google Drive (terisolasi & privat)
- **Pengelolaan Source Code & Testing:** Google `clasp` (`backend/src`), Firebase CLI, Node.js `node:test` + GAS Runtime Mock

---

## 3. Arsitektur Ringkas

```text
Browser (Desktop / Tablet / Smartphone)
  └─▶ google.script.run.apiDispatch({ action, token, payload })
        └─▶ RateLimitMiddleware -> AuthMiddleware -> RbacMiddleware -> ValidationMiddleware
              └─▶ Services (Auth, Attendance, Geo, DriveStorage, Leave, Correction, Report, DataLifecycle)
                    ├─▶ Repositories (BaseRepository Batch I/O + CacheService + LockService) ──▶ Google Sheets (15 Tables)
                    └─▶ DriveStorageService / DataLifecycleService ──▶ Google Drive (Private Folders)
```

---

## 4. Persyaratan

- Akun Google dengan Google Apps Script API aktif
- Node.js `>= 20.0.0` dan npm
- Google `@google/clasp` (`>= 3.3.0`) untuk sinkronisasi kode lokal ke GAS

---

## 5. Instalasi, Konfigurasi & Deployment

1. **Siapkan Sumber Daya Google Workspace & Firebase:**
   - Buat 1 Google Spreadsheet kosong & 1 folder root Google Drive (**Private**).
   - Salin `.firebaserc.example` menjadi `.firebaserc` dan isi project ID Firebase (`development` & `production`).
2. **Deploy Backend Google Apps Script (`backend/`):**
   ```powershell
   cd backend
   clasp login
   clasp create --type webapp --title "Nusantara Presence Backend" --rootDir ./src
   clasp push
   ```
   - Atur `ScriptProperties` (`SPREADSHEET_ID`, `DRIVE_ROOT_FOLDER_ID`, `HMAC_SECRET`, `PASSWORD_PEPPER`, dan `GATEWAY_SECRET` + `REQUIRE_GATEWAY_SECRET=true` jika memakai Mode 2 Gateway).
   - Jalankan `setupDatabaseAndSeed()`, pasang trigger harian/bulanan, lalu deploy Web App (`Execute as: Me`, `Who has access: Anyone`).
3. **Deploy Frontend ke Firebase Hosting (dan Optional Cloud Function Gateway):**
   - Buat `.env.production` dari `.env.production.example` dan jalankan `npm run frontend:env:prod`.
   - **Mode 1 (Spark Plan — Direct GAS Simple Request):** `firebase use production` lalu `npm run deploy:hosting`.
   - **Mode 2 (Blaze Plan — Custom Domain `/api/**` via Cloud Function Gateway):** Setel secrets `GAS_WEBAPP_URL` dan `GATEWAY_SECRET` di Firebase Secret Manager, lalu jalankan `npm run deploy:gateway`.
4. **Hubungkan Custom Domain (`absensi.namadomain.com`):** Ikuti panduan DNS TXT/A/CNAME dan HTTPS SSL pada [FIREBASE_HOSTING_AND_DOMAIN.md](docs/FIREBASE_HOSTING_AND_DOMAIN.md).

---

## 6. Pengujian Lokal

Jalankan suite pengujian unit, integrasi, keamanan, dan simulasi skala 150 karyawan:
```powershell
npm test
```

---

## 7. Batasan Teknis Google Apps Script

- **Batas Waktu Eksekusi:** Maksimal 6 menit per eksekusi (antarmuka dan *batch I/O* dirancang selesai < 3–5 detik).
- **Konkurensi:** Maksimal 30 eksekusi simultan per skrip; penulisan baris dilindungi `LockService.getScriptLock()`.
- **Kapasitas Google Sheets:** Maksimal 10 juta sel per spreadsheet; dimitigasi dengan `DataLifecycleService.runDataRetentionArchive()` dan monitoring kuota di halaman Pengaturan Sistem.
- **Keterbatasan Sensor Klien:** GPS browser dan selfie tidak diperlakukan sebagai anti-kecurangan mutlak; sistem menyediakan akurasi threshold, deteksi *clock drift*, pencatatan `anomaly_flags`, dan verifikasi visual Admin.

---

## 8. Indeks Dokumentasi Teknis (`docs/`)

1. [SYSTEM_ARCHITECTURE.md](docs/SYSTEM_ARCHITECTURE.md) — Arsitektur sistem, strategi performa, dan struktur folder modular.
2. [FIREBASE_HOSTING_AND_DOMAIN.md](docs/FIREBASE_HOSTING_AND_DOMAIN.md) — Arsitektur hybrid Firebase Hosting + GAS, evaluasi CORS/redirect, custom domain & DNS, serta pengelolaan environment.
2. [DATABASE_DESIGN.md](docs/DATABASE_DESIGN.md) — Skema 15 tabel Google Sheets berbasis UUID, ERD, dan struktur folder Drive.
3. [USER_ROLES.md](docs/USER_ROLES.md) — Kebijakan ketat 2 role (`ADMIN` & `EMPLOYEE`), matriks izin, dan aturan kepemilikan data.
4. [API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md) — Kontrak gateway RPC `apiDispatch`, envelope, dan daftar endpoint.
5. [SECURITY.md](docs/SECURITY.md) — *Threat model*, manajemen rahasia, hashing sandi, sesi HMAC, dan kontrol anti-tampering.
6. [SECURITY_AUDIT_REPORT.md](docs/SECURITY_AUDIT_REPORT.md) — Hasil audit keamanan, perbaikan, hasil uji, dan *checklist* Go-Live.
7. [DEVELOPMENT_GUIDE.md](docs/DEVELOPMENT_GUIDE.md) — Panduan pengembangan lokal, konvensi `clasp`, dan rilis Staging → Production.
8. [DEPLOYMENT_GUIDE.md](docs/DEPLOYMENT_GUIDE.md) — Langkah konfigurasi Spreadsheet, Drive, `ScriptProperties`, triggers, dan pemulihan backup.
9. [USER_GUIDE.md](docs/USER_GUIDE.md) — Panduan operasional lengkap bagi Administrator dan Karyawan.
10. [IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md) — Peta jalan pengembangan bertahap Fase 0–7.
