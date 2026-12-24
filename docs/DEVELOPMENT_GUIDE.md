# Panduan Pengembangan — Employee Attendance Management System

> **Versi Dokumen:** 1.0.0  
> **Lingkungan Terverifikasi (Audit Lokal):** Windows PowerShell, Git `2.54.0`, Node.js `v24.15.0`, npm `11.12.1`, Google `clasp` `3.3.0`.

---

## 1. Prasyarat & Persiapan Lingkungan Lokal

### 1.1 Perangkat Lunak yang Dibutuhkan
- **Node.js (>= 20 LTS)** & **npm** (untuk menjalankan unit test Jest, linter, dan perintah `clasp`).
- **Google `clasp` (`@google/clasp`)** versi `3.3.0` atau terbaru secara global (`npm install -g @google/clasp`) atau lokal via `npx clasp`.
- **Akun Google** dengan **Google Apps Script API** diaktifkan pada [script.google.com/home/usersettings](https://script.google.com/home/usersettings).

### 1.2 Autentikasi `clasp` & Inisialisasi Proyek GAS
Saat audit awal repositori, berkas kredensial `~/.clasprc.json` dan `.clasp.json` belum tersedia. Sebelum melakukan *push* kode ke Google Apps Script pada Fase 1:

1. **Inisialisasi Git lokal** (jika belum dilakukan):
   ```powershell
   git init
   ```
2. **Login ke Google `clasp`** (membuat `~/.clasprc.json` di profil pengguna, **jangan pernah commit file ini**):
   ```powershell
   clasp login
   ```
3. **Buat proyek GAS baru** atau hubungkan dengan Script ID yang sudah ada:
   ```powershell
   # Opsi A: Buat standalone Web App script baru
   clasp create --type webapp --title "Attendance Management System" --rootDir ./src

   # Opsi B: Salin template .clasp.json.example menjadi .clasp.json dan isi scriptId
   Copy-Item .clasp.json.example .clasp.json
   ```
4. **Instal dependensi pengembangan lokal** (saat fase implementasi testing dimulai):
   ```powershell
   npm install
   ```

---

## 2. Konvensi `clasp` & Eksekusi Google Apps Script (V8)

### 2.1 Perilaku Namespace Global di GAS
- `clasp` dengan `"rootDir": "src"` akan mengunggah seluruh berkas `.gs`, `.html`, dan `appsscript.json` di dalam folder `src/` (selain yang diblokir oleh `.claspignore`).
- Di runtime V8 Google Apps Script, seluruh berkas `.gs` berada dalam **satu lingkup global bersama**, meskipun di lokal tersusun dalam subfolder (`src/backend/services/`, `src/backend/repositories/`, dll.).
- **Aturan Penamaan Wajib:**
  - Hindari nama fungsi top-level yang bentrok antarfile (mis. `validate()`).
  - Bungkus fungsi setiap modul di dalam objek/class/namespace unik sesuai nama file, misalnya:
    - `AttendanceService.checkIn(...)` di `src/backend/services/AttendanceService.gs`
    - `AttendanceRepository.findByEmployeeAndDate(...)` di `src/backend/repositories/AttendanceRepository.gs`
    - `GeoUtil.calculateDistanceMeters(...)` di `src/backend/utils/GeoUtil.gs`
- **Urutan Muat File (Load Order):** Di GAS, urutan pemuatan antar `.gs` tidak selalu dijamin jika eksekusi terjadi pada level top-level saat inisialisasi skrip. Oleh karena itu:
  - **Jangan** memanggil fungsi atau membaca `PropertiesService` di level *top-level* saat file dideklarasikan; lakukan inisialisasi secara *lazy* di dalam fungsi (mis. `AppConfig.getSpreadsheetId()`).

### 2.2 Konvensi Frontend `HtmlService`
- Berkas CSS dan JS frontend disimpan sebagai file `.html` di `src/frontend/styles/*.css.html` dan `src/frontend/scripts/*.js.html` (dibungkus tag `<style>...</style>` dan `<script>...</script>`) agar dapat disisipkan menggunakan helper `include('frontend/styles/base.css')` di `Code.gs`.
- Dengan `clasp` `rootDir: "src"`, referensi file HTML di `HtmlService.createTemplateFromFile(...)` menggunakan path relatif terhadap `src/` tanpa ekstensi `.html` (mis. `frontend/index`).

---

## 3. Aturan Pemisahan Modul & Standar Kode

### 3.1 Batasan Tanggung Jawab Lapisan
1. **`Code.gs` (Entry Point):** Hanya berisi `doGet(e)`, `include(filename)`, `apiDispatch(request)`, dan fungsi trigger/setup. Tidak boleh berisi query `SpreadsheetApp` maupun aturan bisnis.
2. **`middleware/`:** Hanya menangani autentikasi, RBAC, *rate limiting*, dan validasi skema input.
3. **`services/`:** Berisi seluruh logika bisnis (perhitungan keterlambatan, validasi jarak Haversine, aturan pengajuan cuti/koreksi). **Dilarang** mengakses `SpreadsheetApp` langsung—wajib melalui `repositories/`.
4. **`repositories/`:** Satu-satunya lapisan yang boleh memanggil `SpreadsheetApp` (mewarisi pola dari `BaseRepository`). Wajib memakai *batch read/write* (`getValues()` / `setValues()`), *header-based mapping*, dan `CacheUtil` untuk tabel master.
5. **`utils/`:** Fungsi murni tanpa efek samping bisnis (`UuidUtil`, `CryptoUtil`, `GeoUtil`, `DateUtil`, `LockUtil`, `CacheUtil`, `ResponseUtil`).
6. **`frontend/`:** Dilarang keras menyimpan logika kalkulasi gaji/telat/radius otoritatif, rahasia, atau data seluruh karyawan untuk akun `EMPLOYEE`.

### 3.2 Konvensi Penamaan & Dokumentasi Kode
- **Bahasa Kode:** Identifier kode (nama file, class, fungsi, variabel, kolom sheet, enum API) menggunakan **bahasa Inggris** yang konsisten; teks UI dan dokumentasi pengguna/teknis menggunakan **bahasa Indonesia** yang jelas dan profesional.
- **Docstring:** Setiap fungsi publik pada `services/`, `repositories/`, dan `utils/` wajib memiliki JSDoc singkat (`@param`, `@returns`).
- **Respon Error:** Gunakan `ResponseUtil.error(code, message, details, correlationId)` agar pesan internal/stack trace tidak pernah bocor ke pengguna akhir.

---

## 4. Konfigurasi Lingkungan & `ScriptProperties`

Setelah `clasp push` pertama pada Fase 1, atur variabel berikut di **Google Apps Script Editor → Project Settings → Script Properties** (atau jalankan helper setup khusus Admin yang tidak menyimpan nilai rahasia di repo):

| Property Key | Nilai | Catatan |
| :--- | :--- | :--- |
| `SPREADSHEET_ID` | ID Google Sheet database | Buat 1 Spreadsheet terpisah untuk *Staging* dan *Production* |
| `DRIVE_ROOT_FOLDER_ID` | ID Folder Google Drive | Folder root penyimpanan selfie & lampiran |
| `HMAC_SECRET` | String acak >= 64 karakter hex | Dibangkitkan via generator kriptografis |
| `PASSWORD_PEPPER` | String acak >= 32 karakter hex | Jangan diubah setelah akun dibuat |
| `ENV_MODE` | `staging` atau `production` | Mengontrol mode diagnostik |

---

## 5. Strategi Pengujian Lokal & di GAS

Karena eksekusi di Google Apps Script lambat untuk *feedback loop* cepat, pengujian dibagi menjadi dua tingkat:

1. **Pengujian Lokal (Node.js + Jest di `tests/`):**
   - File `.gs` diimpor/dievaluasi dalam test runner menggunakan *mock adapter* pada `tests/mocks/` (`SpreadsheetApp`, `DriveApp`, `CacheService`, `LockService`, `PropertiesService`, `Utilities`).
   - Wajib menguji:
     - `GeoUtil` (perhitungan Haversine akurat pada berbagai jarak & batas radius).
     - `CryptoUtil` & `AuthService` (hashing, constant-time verify, brute-force lock).
     - `RbacMiddleware` (penolakan `EMPLOYEE` pada seluruh action `admin.*`, pencegahan IDOR).
     - `AttendanceService` (check-in tepat waktu, telat, di luar radius, check-in ganda, overnight shift, check-out early leave).
     - `LeaveService` & `CorrectionService` (overlap tanggal, hari libur, sinkronisasi ke `Attendance`).
2. **Pengujian Integrasi di Staging GAS (`clasp push` + Web App Test Deployment):**
   - Verifikasi nyata pada Google Sheets & Google Drive: uji *concurrency* dengan beberapa browser/tab bersamaan, uji kamera smartphone iOS Safari & Android Chrome, dan verifikasi perizinan `executeAs: USER_DEPLOYING`.

---

## 6. Alur Rilis & Deployment (`Staging` → `Production`)

1. Jalankan seluruh suite pengujian lokal (`npm test`) dan pastikan 100% lulus.
2. Pastikan `.claspignore` mengecualikan `docs/`, `tests/`, dan file konfigurasi lokal.
3. Jalankan `clasp push` ke proyek GAS **Staging**, buat versi baru (`clasp version "vX.Y.Z-rc"`), dan uji lewat URL Web App Staging pada smartphone & desktop.
4. Setelah lolos UAT, lakukan `clasp push` & `clasp deploy` ke Deployment ID **Production** (gunakan `clasp deploy -i <DEPLOYMENT_ID>` agar URL Web App karyawan tidak berubah-ubah setiap rilis).
