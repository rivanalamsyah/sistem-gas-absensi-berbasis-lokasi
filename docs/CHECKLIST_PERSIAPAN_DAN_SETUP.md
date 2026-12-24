# Checklist Persiapan & Panduan Setup Step-by-Step (Dari Nol Hingga Siap Pakai)

Dokumen ini adalah panduan praktis langkah demi langkah untuk menyiapkan seluruh infrastruktur **Firebase**, **Google Workspace (Sheets, Drive, Apps Script)**, **Custom Domain**, hingga **pengaturan awal di dalam aplikasi** sebelum digunakan oleh karyawan perusahaan.

---

## Ringkasan Apa Saja yang Harus Disiapkan

Sebelum memulai instalasi, pastikan Anda sudah menyiapkan **6 hal utama** berikut:

| No | Kebutuhan | Fungsi | Biaya / Paket |
| :-: | :--- | :--- | :--- |
| 1 | **Akun Google Utama (Service/Admin)** | Pemilik tunggal Google Sheets, Google Drive, dan Google Apps Script (`USER_DEPLOYING`) | Gratis (Gmail biasa atau Google Workspace) |
| 2 | **Akun & Project Firebase** | Hosting frontend statis, SSL gratis, CDN, dan custom domain | **Spark Plan (Gratis)** untuk Mode 1, atau **Blaze Plan (Pay-as-you-go)** untuk Mode 2 Gateway |
| 3 | **Domain / Subdomain Perusahaan** | Alamat web resmi aplikasi, mis. `absensi.namadomain.com` + akses panel DNS (Cloudflare, Niagahoster, Route53, dll.) | Mengikuti domain milik perusahaan |
| 4 | **Perangkat Lokal (Laptop/PC)** | Terpasang **Node.js (>= 20)**, **Git**, **`clasp` (`@google/clasp`)**, dan **Firebase CLI (`firebase-tools`)** | Gratis |
| 5 | **Data Master Perusahaan** | Daftar departemen, titik koordinat (`lat`/`lng`) kantor & radius (meter), jam shift, hari libur, dan daftar karyawan | Data internal HR |
| 6 | **Perangkat Uji (HP + Desktop)** | 1 HP Android/iOS dengan GPS & kamera depan untuk uji coba langsung di domain HTTPS | Perangkat tim penguji |

---

## Langkah 1 — Persiapkan Perangkat Lunak Lokal

Buka terminal (PowerShell / Command Prompt) dan pastikan tools berikut sudah terpasang:

```powershell
node -v        # Minimal v20.0.0
npm -v
git --version
clasp -v       # Jika belum ada: npm install -g @google/clasp
firebase --version  # Jika belum ada: npm install -g firebase-tools
```

> **Catatan:** Jangan jalankan `npm install` di folder root jika hanya memakai Mode 1 (`GAS_DIRECT`), karena root proyek tidak memerlukan paket eksternal. Jika memakai Mode 2 (`GATEWAY`), nanti Anda hanya perlu `npm install` di dalam folder `gateway/`.

---

## Langkah 2 — Pilih Mode Arsitektur Deployment

Tentukan salah satu mode berikut sebelum menyiapkan Firebase:

| Kriteria | Mode 1: `GAS_DIRECT` (Spark Plan) | Mode 2: `GATEWAY` (Blaze Plan — Direkomendasikan) |
| :--- | :--- | :--- |
| **Biaya Firebase** | **Gratis (Spark Plan)** | **Blaze Plan** (tetap gratis dalam kuota bebas bulanan Cloud Functions jika trafik kecil, namun wajib menautkan kartu/billing) |
| **Visibilitas URL GAS** | URL `script.google.com/.../exec` terlihat di tab Network DevTools browser | **Tersembunyi sepenuhnya** di server; browser hanya melihat `https://absensi.namadomain.com/api/dispatch` |
| **Kontrol CORS** | Mengandalkan token sesi HMAC di backend (GAS mengembalikan `*`) | **Terkunci ketat** hanya untuk domain custom Anda (`ALLOWED_ORIGINS`) |
| **Firebase Auth ID Token** | Memakai autentikasi email + sandi internal aplikasi | Mendukung verifikasi kriptografis Firebase Auth ID Token via `firebase-admin` + autentikasi internal |

---

## Langkah 3 — Siapkan Google Sheets & Google Drive (Database & Foto)

Gunakan **1 akun Google pemilik sistem** (disarankan akun khusus IT/HR perusahaan, bukan akun pribadi karyawan biasa):

1. **Buat Google Spreadsheet Database:**
   - Buka [sheets.new](https://sheets.new).
   - Beri nama: `DB_Attendance_Production` (dan buat 1 lagi `DB_Attendance_Dev` jika ingin lingkungan staging terpisah).
   - Salin **Spreadsheet ID** dari URL browser:
     `https://docs.google.com/spreadsheets/d/`**`[SPREADSHEET_ID]`**`/edit`
   - Klik tombol **Share** → pastikan akses tetap **Restricted (Hanya Anda / Akun Pemilik)**. **Jangan** bagikan ke karyawan.

2. **Buat Folder Root Google Drive:**
   - Buka [drive.google.com](https://drive.google.com) → klik **New → New folder** → beri nama `AttendanceSystemStorage`.
   - Buka folder tersebut lalu salin **Folder ID** dari URL browser:
     `https://drive.google.com/drive/folders/`**`[DRIVE_ROOT_FOLDER_ID]`**
   - Pastikan akses folder tetap **Restricted (Private)**.

---

## Langkah 4 — Siapkan & Deploy Backend Google Apps Script (`clasp`)

1. **Aktifkan Google Apps Script API:**
   - Buka [script.google.com/home/usersettings](https://script.google.com/home/usersettings) menggunakan akun pemilik yang sama → ubah **Google Apps Script API** menjadi **ON**.

2. **Login `clasp` dan Buat Proyek GAS:**
   ```powershell
   cd backend
   clasp login
   clasp create --type webapp --title "Nusantara Presence Backend" --rootDir ./src
   ```
   Perintah di atas otomatis membuat `backend/.clasp.json` (jangan pernah commit berkas ini).

3. **Push Source Code Backend ke Google Apps Script:**
   ```powershell
   clasp push
   ```
   *(Jika ditanya apakah ingin menimpa `appsscript.json`, jawab `y`.)*

4. **Siapkan Nilai Rahasia (`ScriptProperties`):**
   - Generate 3 string acak yang kuat (bisa di terminal dengan Node.js):
     ```powershell
     node -e "const c=require('crypto'); console.log('HMAC_SECRET=' + c.randomBytes(32).toString('hex')); console.log('PASSWORD_PEPPER=' + c.randomBytes(16).toString('hex')); console.log('GATEWAY_SECRET=' + c.randomBytes(32).toString('hex'));"
     ```
   - Buka editor Google Apps Script (`clasp open-script`) → klik ikon **Project Settings (Roda Gigi)** di kiri → gulir ke bawah ke **Script Properties** → klik **Add script property** dan isi satu per satu:

     | Nama Property | Nilai yang Diisikan | Wajib? |
     | :--- | :--- | :---: |
     | `SPREADSHEET_ID` | ID Google Spreadsheet dari Langkah 3 | Ya |
     | `DRIVE_ROOT_FOLDER_ID` | ID Folder Drive dari Langkah 3 | Ya |
     | `HMAC_SECRET` | Nilai acak `HMAC_SECRET` yang baru di-generate | Ya |
     | `PASSWORD_PEPPER` | Nilai acak `PASSWORD_PEPPER` yang baru di-generate *(jangan pernah diubah setelah user dibuat)* | Ya |
     | `ENV_MODE` | `production` | Ya |
     | `INITIAL_ADMIN_PASSWORD` | Kata sandi kuat Admin perdana (min. 12 karakter, mis. campur huruf/angka/simbol) | Opsional (hapus setelah Step 5) |
     | `REQUIRE_GATEWAY_SECRET` | `true` (jika pilih **Mode 2**), atau `false` (jika pilih **Mode 1**) | Ya |
     | `GATEWAY_SECRET` | Nilai acak `GATEWAY_SECRET` yang baru di-generate | Wajib jika Mode 2 |

5. **Inisialisasi 15 Sheet & Akun Admin Awal (`setupDatabaseAndSeed`):**
   - Di editor GAS, buka menu **Editor (`<>`)** → pilih file `Code.gs`.
   - Pada dropdown fungsi di toolbar atas, pilih **`setupDatabaseAndSeed`** → klik **Run**.
   - Saat muncul popup *Authorization required* → klik **Review permissions** → pilih akun Google pemilik → jika muncul *"Google hasn't verified this app"*, klik **Advanced → Go to ... (unsafe) → Allow**.
   - Periksa Google Spreadsheet Anda: **15 sheet** beserta header dan aturan validasi sudah terbentuk otomatis, dan akun Admin awal `admin@perusahaan.co.id` sudah terdaftar.
   - *(Jika tadi tidak mengisi `INITIAL_ADMIN_PASSWORD`, lihat Execution Log di editor GAS untuk menyalin kata sandi sementara yang tercetak. Setelah selesai seed, hapus `INITIAL_ADMIN_PASSWORD` dari Script Properties demi keamanan.)*

6. **Pasang Trigger Otomatis Backup & Retensi:**
   - Di editor GAS, buka menu **Triggers (ikon jam)** di sebelah kiri → **+ Add Trigger**:
     - **Trigger 1 (Backup Harian):** Function `scheduledDailyBackup` | Event source: `Time-driven` | Type: `Day timer` | Time: `1am to 2am`.
     - **Trigger 2 (Arsip Bulanan):** Function `scheduledMonthlyRetention` | Event source: `Time-driven` | Type: `Month timer` | Day: `1st` | Time: `2am to 3am`.

7. **Deploy GAS sebagai Web App:**
   - Klik **Deploy → New deployment** → klik ikon roda gigi di samping *Select type* → pilih **Web app**.
   - Description: `v1.0.0 Production API`.
   - **Execute as:** `Me` (`USER_DEPLOYING`).
   - **Who has access:** `Anyone` (`ANYONE_ANONYMOUS`).
   - Klik **Deploy**, lalu salin **Web app URL** (`https://script.google.com/macros/s/.../exec`).
   - Kembali ke folder root proyek di terminal: `cd ..`

---

## Langkah 5 — Siapkan Project Firebase & Konfigurasi Deployment

1. **Buat Project Firebase:**
   - Buka [console.firebase.google.com](https://console.firebase.google.com) → **Create a project** (misal nama: `absensi-perusahaan-prod`).
   - *(Disarankan menonaktifkan Google Analytics jika tidak dibutuhkan agar lebih cepat).*
   - Jika memilih **Mode 2 (Gateway Cloud Function)**, buka menu **Upgrade** di kiri bawah Firebase Console dan ubah paket ke **Blaze (Pay as you go)**. *(Jika memilih **Mode 1**, tetap di Spark Plan Gratis).*
   - Pada menu kiri, buka **Build → Hosting → Get started** untuk mengaktifkan Firebase Hosting di project tersebut.

2. **Hubungkan Firebase CLI ke Project Lokal:**
   ```powershell
   firebase login
   Copy-Item .firebaserc.example .firebaserc
   ```
   Edit `.firebaserc` dan isi dengan Project ID Firebase Anda (jangan commit `.firebaserc`):
   ```json
   {
     "projects": {
       "development": "absensi-perusahaan-dev",
       "production": "absensi-perusahaan-prod"
     }
   }
   ```
   Aktifkan target project:
   ```powershell
   firebase use production
   ```

3. **Siapkan File Environment & Deploy Frontend (+ Gateway jika Mode 2):**

   - **Jika Anda memilih Mode 1 (`GAS_DIRECT` — Spark Plan Gratis):**
     1. Salin `.env.production.example` menjadi `.env.production` dan ubah isinya:
        ```env
        APP_ENV=production
        TRANSPORT_MODE=GAS_DIRECT
        API_ENDPOINT=https://script.google.com/macros/s/GANTI_DENGAN_DEPLOYMENT_ID_GAS_ANDA/exec
        REQUEST_TIMEOUT_MS=25000
        ```
     2. Generate `frontend/public/config/env.js`:
        ```powershell
        npm run frontend:env:prod
        ```
     3. Deploy ke Firebase Hosting:
        ```powershell
        npm run deploy:hosting
        ```

   - **Jika Anda memilih Mode 2 (`GATEWAY` — Blaze Plan, URL GAS Tersembunyi):**
     1. Pastikan `.env.production` memakai konfigurasi Gateway:
        ```env
        APP_ENV=production
        TRANSPORT_MODE=GATEWAY
        API_ENDPOINT=/api/dispatch
        REQUEST_TIMEOUT_MS=25000
        ```
     2. Generate `frontend/public/config/env.js`:
        ```powershell
        npm run frontend:env:prod
        ```
     3. Instal dependensi Cloud Functions di folder `gateway/`:
        ```powershell
        cd gateway
        npm install
        cd ..
        ```
     4. Buat file `gateway/.env` (sudah diabaikan oleh `.gitignore`) untuk mengunci CORS ke custom domain Anda:
        ```env
        ALLOWED_ORIGINS=https://absensi.namadomain.com
        ```
     5. Simpan URL GAS dan `GATEWAY_SECRET` secara rahasia ke **Firebase Secret Manager** (nilai `GATEWAY_SECRET` **harus persis sama** dengan yang Anda isi di `ScriptProperties` GAS pada Langkah 4):
        ```powershell
        firebase functions:secrets:set GAS_WEBAPP_URL
        firebase functions:secrets:set GATEWAY_SECRET
        ```
     6. Deploy Hosting dan Cloud Function Gateway sekaligus:
        ```powershell
        npm run deploy:gateway
        ```

---

## Langkah 6 — Hubungkan Custom Domain & Aktifkan HTTPS

1. Buka **Firebase Console → Hosting** → klik **Add custom domain**.
2. Masukkan subdomain Anda, misalnya `absensi.namadomain.com`, lalu klik **Continue**.
3. **Verifikasi DNS (Record `TXT`):**
   - Masuk ke panel DNS domain Anda (Cloudflare / Niagahoster / DomaiNesia / Route53 / cPanel Zone Editor).
   - Tambahkan record **`TXT`** sesuai nama host dan nilai dari Firebase Console.
4. **Arahkan Trafik (Record `A` / `AAAA` / `CNAME`):**
   - Setelah verifikasi TXT terbaca, masukkan IP record **`A`** (atau target `CNAME`) yang diberikan Firebase pada panel DNS.
   - **PENTING bagi pengguna Cloudflare:** Ubah icon awan menjadi **DNS Only (awan abu-abu)** selama proses verifikasi dan penerbitan SSL oleh Firebase! Jika Proxy (awan oranye) aktif, verifikasi SSL sering gagal atau tertunda.
5. **Verifikasi SSL Aktif:**
   - Tunggu 15 menit – 24 jam hingga status domain di Firebase Hosting Console berubah menjadi **`Connected`**.
   - Uji akses `https://absensi.namadomain.com` di browser dan pastikan ikon gembok HTTPS aktif tanpa peringatan sertifikat.

---

## Langkah 7 — Pengaturan Awal di Dalam Aplikasi (Dashboard Admin)

Setelah `https://absensi.namadomain.com` terbuka dan menampilkan halaman Login:

1. **Login Admin Pertama Kali:**
   - Masuk dengan email `admin@perusahaan.co.id` dan kata sandi awal Anda.
   - Sistem akan langsung meminta Anda mengganti kata sandi (wajib lakukan di sini).
2. **Sesuaikan Pengaturan Sistem (Menu: `Pengaturan Sistem`):**
   - `COMPANY_NAME`: Ubah menjadi nama resmi perusahaan Anda.
   - `DEFAULT_TIMEZONE`: Pastikan `Asia/Jakarta` (atau sesuaikan zona waktu kantor pusat).
   - `MAX_GPS_ACCURACY_METERS`: Default `100` (jika kantor berada di gedung bertingkat/padat sinyal, bisa disetel `100`–`150`).
   - `ALLOW_ANY_ACTIVE_OFFICE_CHECKIN`: Biarkan `false` agar karyawan hanya boleh absen di kantor tugasnya (ubah `true` hanya bila mobilitas lintas cabang diizinkan).
   - `SELFIE_REQUIRED_CHECKIN` & `SELFIE_REQUIRED_CHECKOUT`: Pastikan `true`.
   - `MAX_CORRECTION_LOOKBACK_DAYS`: Default `7` hari.
   - Klik **Simpan Perubahan Konfigurasi**.
3. **Atur Departemen (Menu: `Departemen`):**
   - Tambahkan seluruh divisi/departemen perusahaan (mis. `ENG`, `HRD`, `FIN`, `OPS`).
4. **Atur Lokasi Kantor & Radius Geofence (Menu: `Kantor & Geofence`):**
   - Edit kantor awal `HQ-JKT` atau tambah cabang baru.
   - Masukkan alamat, `latitude`, `longitude` (bisa diambil dari Google Maps atau tombol **Ambil Koordinat Lokasi Perangkat Ini** saat Anda berada di kantor), dan tentukan `radius_meters` (mis. `100`–`200` meter).
   - Periksa lingkaran radius pada pratinjau peta di bawah formulir.
5. **Atur Shift Kerja (Menu: `Manajemen Shift`):**
   - Sesuaikan jam masuk/pulang default (`08:00`–`17:00`), `grace_period_minutes` (mis. `15` menit toleransi telat), dan durasi istirahat (`60` menit), atau tambah shift lain (mis. shift siang / malam).
6. **Atur Hari Libur & Jadwal Khusus (Menu: `Jadwal & Hari Libur`):**
   - Tambahkan daftar tanggal merah nasional dan cuti bersama perusahaan pada tab **Kalender Hari Libur**.
   - Gunakan **Tetapkan Jadwal Massal** jika ada karyawan yang memiliki jadwal shift/kantor khusus di luar pengaturan default-nya.
7. **Daftarkan Karyawan & Buat Akun (Menu: `Manajemen Karyawan`):**
   - Klik **+ Tambah Karyawan**, isi NIK, nama lengkap, email kerja, departemen, kantor default, shift default, dan centang **Buat akun login aplikasi secara otomatis**.
   - Catat **Kata Sandi Sementara** yang muncul satu kali di layar dan kirimkan secara privat kepada karyawan tersebut.

---

## Langkah 8 — Checklist Uji Coba Akhir (Smoke Test Wajib Sebelum Go-Live)

Lakukan pengujian singkat berikut pada `https://absensi.namadomain.com` menggunakan **smartphone nyata (Android/iOS)** dan **desktop**:

- [ ] Login dengan akun Employee uji → sistem meminta ganti kata sandi perdana → berhasil masuk ke Dashboard Employee.
- [ ] Buka menu **Absen** di smartphone → browser meminta izin **Lokasi (GPS)** & **Kamera Depan** → jarak ke kantor tampil akurat dan peta termuat.
- [ ] Coba Check-In dari luar radius (jika memungkinkan) → sistem menolak (`OUTSIDE_GEOFENCE`).
- [ ] Lakukan Check-In di dalam radius kantor dengan selfie → konfirmasi dialog tampil → Check-In sukses.
- [ ] Cek Google Drive folder `/AttendanceSystemStorage/Selfies/YYYY/MM/DD/` → file foto tersimpan dengan status **Private/Restricted**.
- [ ] Cek Google Sheets tab `Attendance` → 1 baris tercatat dengan UUID, jam server WIB, jarak, akurasi GPS, dan Drive File ID foto.
- [ ] Lakukan Check-Out → durasi kerja terhitung benar.
- [ ] Login sebagai Admin di desktop → periksa **Dashboard Admin**, **Data Kehadiran** (buka modal Detail & pastikan foto selfie dan peta tampil), **Laporan Kehadiran** (uji ekspor **CSV** dan **PDF**), serta **Audit Logs**.
- [ ] Di **Pengaturan Sistem**, klik **Backup Spreadsheet** dan pastikan file salinan berhasil terbuat di folder `/Backups/` Google Drive.

Jika seluruh checklist di atas sudah tercentang hijau, sistem siap digunakan oleh seluruh karyawan perusahaan!
