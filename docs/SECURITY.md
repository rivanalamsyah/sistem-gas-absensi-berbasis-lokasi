# Arsitektur Keamanan — Employee Attendance Management System

> **Versi Dokumen:** 1.0.0  
> **Prinsip Utama:** *Zero-Trust Frontend*, *Least Privilege Storage*, *Backend-Enforced Validation*, dan *Auditability*.

---

## 1. Model Ancaman (*Threat Model*) & Mitigasi

| Kategori Ancaman | Skenario Risiko | Kontrol Mitigasi Wajib |
| :--- | :--- | :--- |
| **Bypass Lokasi GPS (Fake GPS / Payload Tampering)** | Karyawan memodifikasi koordinat atau memanggil `google.script.run` dari konsol browser untuk memalsukan jarak kantor. | 1. Perhitungan Haversine & pengecekan `radius_meters` **wajib dieksekusi di backend** (`GeoService`).<br>2. Penolakan otomatis jika `accuracyMeters > MAX_GPS_ACCURACY_METERS` (mis. > 100 m) atau koordinat di luar rentang valid.<br>3. Penentuan timestamp check-in/out **selalu menggunakan jam server** (`new Date()`), bukan jam perangkat klien.<br>4. Bukti foto selfie langsung (`getUserMedia`) disimpan untuk verifikasi visual oleh Admin. |
| **Akses Langsung ke Database Google Sheets / Drive** | Karyawan membuka URL Spreadsheet dan mengedit sendiri jam masuk atau melihat foto rekan kerja. | 1. Web App di-deploy dengan `executeAs: "USER_DEPLOYING"`.<br>2. Google Sheets & folder Drive root hanya dibagikan ke akun pemilik skrip (tidak dibagikan ke karyawan maupun publik).<br>3. Spreadsheet ID dan Drive Folder ID disimpan di `PropertiesService.getScriptProperties()`, bukan di frontend. |
| **Eskalasi Hak Akses & IDOR** | Karyawan mengubah parameter `employeeId` atau memanggil endpoint `admin.*` melalui DevTools. | 1. `AuthMiddleware` memvalidasi token sesi pada setiap panggilan `apiDispatch`.<br>2. `RbacMiddleware` memverifikasi izin role dari tabel `Roles` + `RolePermissions` di server.<br>3. Endpoint *self-service* mengambil `employeeId` hanya dari `session` server, mengabaikan `employeeId` dari klien. |
| **Brute-Force Login** | Penyerang mencoba menebak kata sandi akun karyawan atau Admin berulang kali. | 1. `RateLimitMiddleware` membatasi percobaan login per `username` di `CacheService`.<br>2. Penguncian akun otomatis (`status = LOCKED` / `locked_until`) setelah `MAX_FAILED_LOGIN_ATTEMPTS` (default: 5x gagal -> kunci 15 menit). |
| **Kebocoran Kredensial di Repository / Frontend** | Rahasia (`HMAC_SECRET`, `PEPPER_KEY`, `SPREADSHEET_ID`) ikut ter-commit ke Git atau terkirim ke HTML. | 1. Semua rahasia wajib disimpan di `ScriptProperties` (diatur manual via GAS Project Settings / setup script lokal non-committed).<br>2. `.gitignore` memblokir `.clasp.json`, `.env`, dan file kunci.<br>3. `UserRepository` membersihkan field `password_hash` dan `password_salt` sebelum data dikirim ke service/frontend. |
| **XSS, Clickjacking, & CSV Injection** | Injeksi skrip HTML di kolom `reason`/`notes` atau formula Excel (`=CMD(...)`) saat ekspor CSV. | 1. Escape HTML pada rendering template frontend (`textContent` / fungsi `escapeHtml`).<br>2. `HtmlService` disetel `XFrameOptionsMode.DEFAULT`.<br>3. Sanitasi awalan `=`, `+`, `-`, `@` pada seluruh sel string saat ekspor CSV. |

---

## 2. Manajemen Rahasia (*Secrets Management*)

Seluruh parameter sensitif **dilarang keras** berada di `src/`, `docs/`, `Settings` sheet, maupun kode frontend. Wajib menggunakan `PropertiesService.getScriptProperties()`:

| Kunci `ScriptProperties` | Fungsi | Contoh Cara Penetapan Aman |
| :--- | :--- | :--- |
| `SPREADSHEET_ID` | ID Google Spreadsheet operasional | Diisi melalui GAS Project Settings atau fungsi CLI setup sekali jalan |
| `DRIVE_ROOT_FOLDER_ID` | ID folder root penyimpanan selfie & lampiran | Diisi saat inisialisasi infrastruktur Drive |
| `HMAC_SECRET` | Kunci penandatanganan token sesi (min. 256-bit random hex) | Dibangkitkan acak saat provisioning |
| `PASSWORD_PEPPER` | Rahasia tambahan tingkat aplikasi untuk hashing password | Dibangkitkan acak saat provisioning; **jangan diubah setelah ada user** |
| `ENV_MODE` | `development` / `staging` / `production` | Mengatur tingkat logging & banner lingkungan |

---

## 3. Autentikasi, Password Hashing & Manajemen Sesi

### 3.1 Hashing Password di Lingkungan GAS
Karena Google Apps Script tidak menyediakan pustaka native `bcrypt`/`argon2`, `CryptoUtil` mengimplementasikan **Salted Iterative HMAC-SHA256 / SHA-256 Key Stretching**:
1. Setiap user memiliki `password_salt` acak unik (minimal 16 byte / 32 karakter hex) yang dibuat via `Utilities.getUuid()` + entropi timestamp dan `PASSWORD_PEPPER` dari `ScriptProperties`.
2. Fungsi derivasi menjalankan iterasi pengacakan kriptografis (`Utilities.computeHmacSha256Signature` sebanyak ≥ 5.000 putaran *key stretching* yang terukur masih cepat < 150ms di V8 GAS) untuk menghasilkan `password_hash`.
3. Perbandingan hash saat login menggunakan fungsi **constant-time comparison** (membandingkan panjang dan XOR seluruh karakter) untuk mencegah *timing attack*.

### 3.2 Siklus Token Sesi (`CacheService` + HMAC)
1. Saat login sukses, server membuat `sessionId` acak (UUID v4 + random bytes) dan menandatanganinya dengan `HMAC_SECRET` -> `token = sessionId + "." + hmacSignature`.
2. Metadata sesi disimpan di `CacheService.getScriptCache()` dengan key `sess_<sessionId>` dan TTL sesuai `Settings.SESSION_TTL_MINUTES` (maks. batas GAS `CacheService` 21.600 detik / 6 jam; untuk sesi 8 jam dapat diperpanjang *sliding renewal* hingga batas maksimum atau re-login).
   - Isi cache sesi: `{ userId, employeeId, roleCode, permissions[], issuedAt, expiresAt }`.
3. Pada klien, token disimpan di `sessionStorage` (bukan `localStorage` permanen, atau dengan opsi *clear on logout*) dan dikirim pada setiap payload `apiDispatch`.
4. **Invalidasi Paksa:** Ketika Admin mengubah role, mengunci akun, atau mereset password user, server mencatat `user_revoked_after_<userId>` di `CacheService` / menghapus key sesi sehingga sesi lama langsung ditolak pada request berikutnya.

---

## 4. Pipeline Keamanan Request (`Middleware Chain`)

Setiap panggilan `apiDispatch(request)` wajib melewati urutan gerbang berikut sebelum menyentuh `Service`:

1. **Correlation & Context Init:** Membangkitkan `correlationId` (UUID v4) dan mencatat waktu server kanonik.
2. **`RateLimitMiddleware`:** Memeriksa batas panggilan per token/username menggunakan counter di `CacheService` (mis. maks 10 percobaan login gagal / 15 menit; maks 60 panggilan API / menit per sesi).
3. **`AuthMiddleware`:**
   - Dilewati **hanya** untuk whitelist eksplisit (`["auth.login"]`).
   - Memverifikasi tanda tangan HMAC token, mengambil data sesi dari `CacheService`, memeriksa apakah sesi belum kedaluwarsa atau di-revoke, dan memverifikasi status akun masih `ACTIVE`.
4. **`RbacMiddleware`:**
   - Memetakan setiap `action` ke `requiredPermission` dan `allowedRoles` (konfigurasi statis di backend router + verifikasi terhadap `RolePermissions`).
   - Jika tidak cocok → kembalikan `403 FORBIDDEN` dan tulis entri `DENIED` ke `AuditLogs`.
5. **`ValidationMiddleware`:**
   - Memvalidasi keberadaan field wajib, tipe data, format UUID (`^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$`), batas panjang string, serta rentang koordinat numerik.
6. **`Service` Execution & `AuditService`:**
   - Operasi mutasi data membungkus penulisan ke Google Sheets dengan `LockUtil.withScriptLock(...)` dan menulis jejak ke `AuditLogs` (dengan penyaringan field sensitif agar `password`, `photoBase64`, dan `token` **tidak pernah** masuk ke log).

---

## 5. Keamanan Unggahan Foto Selfie & Lampiran

1. **Validasi Tipe & Ukuran di Backend:**
   - Hanya izinkan prefix MIME `image/jpeg` atau `image/png` untuk selfie; dan `image/jpeg`, `image/png`, `application/pdf` untuk lampiran izin/koreksi.
   - Tolak payload yang melebihi batas ukuran setelah decode (mis. maks. 500 KB untuk selfie, maks. 2 MB untuk lampiran izin).
   - Validasi *magic bytes* header biner hasil decode (`FF D8 FF` untuk JPEG, `89 50 4E 47` untuk PNG, `25 50 44 46` untuk PDF) sebelum menyimpan ke Google Drive.
2. **Isolasi Penyimpanan:**
   - Nama file dibuat ulang secara deterministik di server (`<employee_code>_<type>_<uuid>.<ext>`), tidak pernah menggunakan nama file mentah dari klien (*path traversal prevention*).
   - File disimpan tanpa izin akses publik.

---

## 6. Kebijakan Jejak Audit (`AuditLogs`)

Peristiwa berikut **wajib** selalu dicatat ke `AuditLogs`:
- `AUTH_LOGIN_SUCCESS`, `AUTH_LOGIN_FAILED`, `AUTH_ACCOUNT_LOCKED`, `AUTH_LOGOUT`, `AUTH_PASSWORD_CHANGED`
- `ATTENDANCE_CHECKIN`, `ATTENDANCE_CHECKOUT`, `ATTENDANCE_MANUAL_UPSERT`
- `LEAVE_CREATED`, `LEAVE_CANCELLED`, `LEAVE_APPROVED`, `LEAVE_REJECTED`
- `CORRECTION_CREATED`, `CORRECTION_CANCELLED`, `CORRECTION_APPROVED`, `CORRECTION_REJECTED`
- Seluruh operasi CRUD Admin pada `Employees`, `Users`, `Offices`, `Shifts`, `Schedules`, `Holidays`, dan `Settings`
- Seluruh pelanggaran otorisasi (`RBAC_DENIED`, `IDOR_ATTEMPT`)
