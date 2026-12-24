# Panduan Deployment & Konfigurasi — Employee Attendance Management System

> **Target Platform:** Google Apps Script Web App (`V8 Runtime`) + Google Sheets + Google Drive  
> **Pengelolaan Kode:** Google `clasp` (`rootDir: "src"`)

---

## 1. Persiapan Sumber Daya Google Workspace

Sebelum melakukan deployment, siapkan dua sumber daya berikut menggunakan **satu akun pemilik/service deployment** (disarankan akun khusus sistem atau akun Admin IT perusahaan):

1. **Buat Google Spreadsheet Database:**
   - Buka [sheets.new](https://sheets.new), beri nama misalnya `DB_Attendance_Production`.
   - Salin **Spreadsheet ID** dari URL: `https://docs.google.com/spreadsheets/d/<SPREADSHEET_ID>/edit`.
   - **Keamanan Sharing:** Biarkan akses bersifat **Private (Restricted)** hanya untuk akun pemilik deployment. **Jangan** bagikan ke karyawan maupun publik.

2. **Buat Google Drive Root Folder:**
   - Buka Google Drive, buat folder baru bernama `AttendanceSystemStorage`.
   - Salin **Folder ID** dari URL: `https://drive.google.com/drive/folders/<DRIVE_ROOT_FOLDER_ID>`.
   - **Keamanan Sharing:** Biarkan bersifat **Private (Restricted)**. Sistem akan membuat subfolder `Selfies/YYYY/MM/DD/`, `LeaveAttachments/YYYY/MM/`, `Backups/YYYY/MM/`, dan `Archives/YYYY/` secara otomatis.

---

## 2. Pengaturan `clasp` & Push Backend ke Google Apps Script

1. Aktifkan **Google Apps Script API** di [script.google.com/home/usersettings](https://script.google.com/home/usersettings).
2. Masuk ke direktori `backend/`, login `clasp`, lalu buat proyek GAS:
   ```powershell
   cd backend
   clasp login
   clasp create --type webapp --title "Nusantara Presence - Backend API" --rootDir ./src
   ```
3. Verifikasi manifest [appsscript.json](file:///d:/PROJECT%20RIVAN/sistem-gas-absensi-berbasis-lokasi/backend/src/appsscript.json):
   - `timeZone`: `"Asia/Jakarta"`
   - `runtimeVersion`: `"V8"`
   - `webapp.executeAs`: `"USER_DEPLOYING"`
   - `webapp.access`: `"ANYONE_ANONYMOUS"` *(backend hanya menerima JSON POST di `doPost(e)`, tanpa menyajikan HTML UI)*
4. Unggah kode backend (`backend/src/`):
   ```powershell
   clasp push
   ```

---

## 3. Konfigurasi Script Properties (Kredensial & Rahasia)

Buka editor Google Apps Script (`clasp open-script`) → **Project Settings (ikon roda gigi)** → **Script Properties** → **Add script property**, lalu isi seluruh kunci wajib berikut:

| Property Key | Contoh / Cara Pengisian | Keterangan |
| :--- | :--- | :--- |
| `SPREADSHEET_ID` | ID Google Spreadsheet dari Langkah 1 | Wajib |
| `DRIVE_ROOT_FOLDER_ID` | ID Folder Drive dari Langkah 1 | Wajib |
| `HMAC_SECRET` | String acak 64 karakter hex (`openssl rand -hex 32`) | Rahasia penandatangan token sesi |
| `PASSWORD_PEPPER` | String acak 32+ karakter hex (`openssl rand -hex 16`) | Rahasia hashing sandi; **jangan diubah setelah ada user** |
| `INITIAL_ADMIN_PASSWORD` | Kata sandi kuat minimal 12 karakter (opsional) | Dipakai 1x oleh `setupDatabaseAndSeed()`; hapus property ini setelah seed selesai |
| `REQUIRE_GATEWAY_SECRET` | `true` (Mode 2 Gateway) atau `false` (Mode 1 Direct GAS) | Memaksa seluruh `doPost` membawa `GATEWAY_SECRET` yang sah |
| `GATEWAY_SECRET` | String acak 64 karakter hex (wajib jika Mode 2) | Rahasia server-to-server antara Cloud Function `gateway/` dan GAS |
| `ENV_MODE` | `production` | Mode lingkungan berjalan |

> **Peringatan Keamanan:** Jangan pernah memasukkan nilai `ScriptProperties` ke dalam kode sumber, `Settings` sheet, maupun repositori Git.

---

## 4. Inisialisasi Database (15 Sheet) & Seed Data Awal

1. Di editor Google Apps Script, pilih berkas `Code.gs` dan jalankan fungsi **`setupDatabaseAndSeed`**.
2. Setujui layar *OAuth Consent* untuk izin Google Sheets, Google Drive, dan External/HtmlService milik akun pemilik deployment.
3. Fungsi ini secara idempoten akan:
   - Membuat seluruh **15 sheet** beserta header kolom kanonik dan `DataValidation`.
   - Mengisi data awal `Roles` (`ADMIN`, `EMPLOYEE`), `Permissions`, `RolePermissions`, `Settings`, departemen awal `HRD`, kantor awal `HQ-JKT`, shift `SHF-PAGI`, serta akun Admin perdana `admin@perusahaan.co.id`.
4. Jika `INITIAL_ADMIN_PASSWORD` tidak diisi, periksa **Execution Log** untuk melihat kata sandi sementara yang dibangkitkan, lalu segera login dan ubah kata sandi Anda (dan hapus `INITIAL_ADMIN_PASSWORD` dari `ScriptProperties` jika sebelumnya disetel).

---

## 5. Deployment Web App & Pemasangan Trigger Berkala

### 5.1 Deploy Web App
1. Di editor GAS, klik **Deploy → New deployment** → pilih tipe **Web app** (atau melalui CLI `clasp deploy --description "v1.0.0 Production"`).
2. Pastikan konfigurasi:
   - **Execute as:** `Me` (`USER_DEPLOYING`)
   - **Who has access:** `Anyone` (`ANYONE_ANONYMOUS`) atau `Anyone within <Domain>` jika seluruh karyawan memakai akun Google Workspace perusahaan yang sama tanpa konflik multi-login.
3. Salin **Web app URL** (`https://script.google.com/macros/s/.../exec`) untuk dibagikan kepada karyawan dan Admin.
4. Untuk pembaruan rilis berikutnya, perbarui deployment yang sama agar URL tidak berubah:
   ```powershell
   clasp push
   clasp deploy -i <DEPLOYMENT_ID> --description "v1.0.1"
   ```

### 5.2 Time-Driven Triggers (Backup & Retensi Otomatis)
Di editor GAS → **Triggers (ikon jam)** → **Add Trigger**:
1. **Backup Harian:** Fungsi `scheduledDailyBackup` → *Time-driven* → *Day timer* → `01:00 – 02:00` WIB.
2. **Retensi & Arsip Bulanan:** Fungsi `scheduledMonthlyRetention` → *Time-driven* → *Month timer* → tanggal `1`, `02:00 – 03:00` WIB.

### 5.3 Deployment Frontend ke Firebase Hosting & Custom Domain
Setelah backend GAS di-deploy dan menghasilkan Web App URL (`https://script.google.com/macros/s/<DEPLOY_ID>/exec`):
1. Salin `.firebaserc.example` menjadi `.firebaserc` dan isi project ID Firebase Anda (`development` / `production`).
2. **Mode 1 (Spark Plan — `GAS_DIRECT`):**
   - Salin `.env.production.example` menjadi `.env.production`, isi `TRANSPORT_MODE=GAS_DIRECT` dan `API_ENDPOINT=<GAS_WEBAPP_URL>`.
   - Jalankan `npm run frontend:env:prod`, lalu `firebase use production` dan `npm run deploy:hosting`.
3. **Mode 2 (Blaze Plan — `GATEWAY` via Cloud Functions, URL GAS tersembunyi):**
   - Tetapkan `REQUIRE_GATEWAY_SECRET=true` dan `GATEWAY_SECRET` pada `ScriptProperties` GAS.
   - Masuk ke `gateway/`, instal dependensi (`npm install`), atur secret Cloud Functions (`firebase functions:secrets:set GAS_WEBAPP_URL` dan `GATEWAY_SECRET`), dan jalankan `npm run deploy:gateway`.
4. Hubungkan custom domain (`absensi.namadomain.com`) sesuai panduan lengkap DNS dan SSL di [FIREBASE_HOSTING_AND_DOMAIN.md](docs/FIREBASE_HOSTING_AND_DOMAIN.md).

---

## 6. Prosedur Pemulihan Data (Disaster Recovery)
Jika terjadi kerusakan data operasional:
1. Buka Google Drive folder `/AttendanceSystemStorage/Backups/YYYY/MM/` dan salin File ID backup Spreadsheet yang diinginkan.
2. Panggil endpoint `admin.system.restoreFromBackup` dengan `{ backupFileId }` (atau jalankan `DataLifecycleService.restoreFromBackup(null, { backupFileId })` dari editor GAS).
3. Sistem secara otomatis membuat snapshot cadangan pra-pemulihan terlebih dahulu, memvalidasi kelengkapan 15 sheet di file backup, lalu memulihkan seluruh data secara atomik dalam `ScriptLock`.
