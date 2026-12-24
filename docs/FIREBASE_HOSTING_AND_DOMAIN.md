# Arsitektur Firebase Hosting, Custom Domain, DNS & API Gateway

> **Tujuan:** Menjalankan frontend aplikasi di domain perusahaan sendiri (misalnya `https://absensi.namadomain.com`) melalui Firebase Hosting (HTTPS/SSL otomatis + CDN global), dengan backend Google Apps Script tetap mengelola seluruh logika bisnis, Google Sheets, dan Google Drive secara terpisah.

---

## 1. Evaluasi Keterbatasan Teknis Integrasi Firebase Hosting ↔ Google Apps Script

Sebelum memilih pola komunikasi API, berikut batasan platform Google Apps Script yang wajib diperhitungkan:

1. **Firebase Hosting `rewrites` tidak mendukung proxy ke URL eksternal (`script.google.com`):**
   - `firebase.json` `rewrites` hanya menerima file statis, Cloud Functions (`function`), Cloud Run (`run`), atau Dynamic Links.
2. **Perilaku CORS, Preflight `OPTIONS`, dan HTTP 302 Redirect pada GAS Web App:**
   - Endpoint GAS Web App (`https://script.google.com/macros/s/<ID>/exec`) **tidak merespons** preflight `OPTIONS`. Jika browser mengirim `Content-Type: application/json` atau header `Authorization: Bearer ...` langsung ke `script.google.com`, browser akan memblokir request karena gagal CORS preflight.
   - Selain itu, `script.google.com` mengembalikan **HTTP 302 Redirect** ke `script.googleusercontent.com/macros/echo?...` (yang mengembalikan header `Access-Control-Allow-Origin: *` dan isi `ContentService`).
   - Implikasinya untuk pemanggilan langsung dari browser (`Mode 1: GAS_DIRECT`):
     - Browser wajib memakai **CORS Simple Request**: `method: 'POST'`, `redirect: 'follow'`, `headers: { 'Content-Type': 'text/plain;charset=utf-8' }`, tanpa header custom `Authorization`.
     - **Keterbatasan Mode 1:** URL GAS (`script.google.com/.../exec`) masih terlihat di tab Network DevTools browser, dan karena `script.googleusercontent.com` mengirim `Access-Control-Allow-Origin: *`, keamanan harus 100% bertumpu pada token sesi kriptografis di body request (`AuthMiddleware` + `RbacMiddleware` + `RateLimitMiddleware`).
3. **Solusi Enterprise Tanpa Ekspos URL GAS (`Mode 2: Cloud Function API Gateway`):**
   - Menggunakan Firebase Cloud Functions v2 ([gateway/index.js](file:///d:/PROJECT%20RIVAN/sistem-gas-absensi-berbasis-lokasi/gateway/index.js)) + [firebase.gateway.json](file:///d:/PROJECT%20RIVAN/sistem-gas-absensi-berbasis-lokasi/firebase.gateway.json) (`rewrite` `/api/**` → `apiGateway`).
   - **Keunggulan Mode 2:**
     - Frontend hanya memanggil `https://absensi.namadomain.com/api/dispatch`. URL `script.google.com` disimpan rahasia di Google Secret Manager (`GAS_WEBAPP_URL`) dan tidak pernah terlihat di browser!
     - `gateway/` mengunci CORS khusus untuk `ALLOWED_ORIGINS=https://absensi.namadomain.com`.
     - `gateway/` menyuntikkan `GATEWAY_SECRET` server-to-server; GAS (`REQUIRE_GATEWAY_SECRET=true`) menolak siapa pun yang mencoba memanggil URL GAS secara langsung tanpa melalui gateway!
     - Mendukung verifikasi kriptografis **Firebase Auth ID Token** (`firebase-admin` `verifyIdToken`) apabila perusahaan mengaktifkan Firebase Authentication, lalu memetakan `email`/`uid` terverifikasi ke akun `ADMIN` atau `EMPLOYEE` di Google Sheets tanpa pernah mempercayai role dari frontend.
   - **Catatan Biaya Firebase:** Mode 1 (`GAS_DIRECT`) berjalan di **Firebase Spark Plan (Gratis)** termasuk custom domain & SSL; sedangkan Mode 2 (`Cloud Functions`) memerlukan **Firebase Blaze Plan (Pay-as-you-go)**.

---

## 2. Diagram Perbandingan Arsitektur Komunikasi

```mermaid
flowchart LR
    subgraph Browser["Browser Pengguna (https://absensi.namadomain.com)"]
        FE["Frontend Statis\n(Firebase Hosting CDN + SSL)"]
    end

    subgraph Mode2["Mode 2: API Gateway (Direkomendasikan — Blaze Plan)"]
        GW["Cloud Function apiGateway\n- Kunci CORS Custom Domain\n- Verifikasi Firebase ID Token (RS256)\n- Suntik GATEWAY_SECRET"]
    end

    subgraph GAS["Backend Google Apps Script (backend/src)"]
        DOPOST["doPost(e) -> ContentService JSON\n- Cek GATEWAY_SECRET (jika aktif)\n- AuthMiddleware & RbacMiddleware\n- Geo, Attendance, Sheets, Drive"]
    end

    FE -->|"Mode 2: POST /api/dispatch\n(URL GAS Tersembunyi)"| GW
    GW -->|"Server-to-Server POST\n+ GATEWAY_SECRET"| DOPOST
    FE -.->|"Mode 1 (Spark Plan): POST text/plain\nCORS Simple Request (redirect: follow)"| DOPOST
```

---

## 3. Pengaturan Custom Domain, DNS & SSL di Firebase Hosting

1. Buka **Firebase Console** → pilih project → **Hosting** → **Add custom domain**.
2. Masukkan subdomain yang diinginkan, misalnya `absensi.namadomain.com` (atau domain apex).
3. **Verifikasi Kepemilikan Domain (TXT Record):**
   - Tambahkan record `TXT` yang diberikan Firebase pada panel DNS provider domain Anda (Cloudflare, Niagahoster, Route53, GoDaddy, dll.):
     - Host/Name: `@` atau `absensi` (sesuai instruksi Firebase)
     - Value: `hosting-site=<firebase-project-id>` atau string verifikasi dari Firebase Console.
4. **Arahkan Trafik DNS (A / AAAA / CNAME Records):**
   - Setelah verifikasi TXT selesai, Firebase memberikan alamat IP `A` (dan `AAAA` jika ada) atau target `CNAME` untuk subdomain.
   - **Penting jika memakai Cloudflare DNS:** Setel status proxy DNS menjadi **DNS Only (awan abu-abu)** terlebih dahulu selama proses verifikasi & penerbitan sertifikat SSL Let's Encrypt oleh Google/Firebase Hosting! Setelah status di Firebase Hosting menjadi **Connected (HTTPS Active)**, biarkan DNS Only atau sesuaikan mode SSL Full (Strict).
5. **Provisioning SSL Otomatis:**
   - Firebase Hosting otomatis menerbitkan sertifikat SSL TLS dan mengaktifkan pengalihan HTTP → HTTPS. Proses propagasi DNS & SSL umumnya memakan waktu 15 menit hingga 24 jam.

---

## 4. Panduan Pengelolaan Environment (`development` vs `production`)

| Komponen | Environment `development` | Environment `production` |
| :--- | :--- | :--- |
| **Firebase Project** | Alias `development` di `.firebaserc` | Alias `production` di `.firebaserc` |
| **Domain Akses** | `https://<dev-project>.web.app` atau `dev-absensi.namadomain.com` | `https://absensi.namadomain.com` |
| **Frontend Config** | `npm run frontend:env:dev` (dari `.env.development`) | `npm run frontend:env:prod` (dari `.env.production`) |
| **GAS Backend** | Proyek GAS & Spreadsheet Staging terpisah (`backend/.clasp.json` dev) | Proyek GAS & Spreadsheet Production (`backend/.clasp.json` prod) |
| **ScriptProperties** | `ENV_MODE=development`, `SPREADSHEET_ID=<STAGING_ID>` | `ENV_MODE=production`, `SPREADSHEET_ID=<PROD_ID>`, `REQUIRE_GATEWAY_SECRET=true` (untuk Mode 2) |

---

## 5. Keterbatasan Integrasi & Catatan Operasional

1. **Perizinan GPS & Kamera pada Custom Domain:** `Geolocation API` dan `MediaDevices.getUserMedia()` **wajib** dijalankan di konteks aman (`HTTPS`). Pastikan custom domain sudah berstatus **Connected (HTTPS)** dan header `Permissions-Policy: geolocation=(self), camera=(self)` pada `firebase.json` tidak diblokir.
2. **Cold Start Cloud Function (Mode 2) & GAS:** Permintaan pertama setelah periode idle dapat mengalami *cold start* 1–3 detik; timeout HTTP frontend disetel `25.000 ms` (`requestTimeoutMs`) dengan penanganan error `REQUEST_TIMEOUT` / `NETWORK_ERROR` yang informatif.
3. **Upload Foto Selfie Melalui Gateway / GAS:** Foto selfie dikompresi di klien via Canvas (~40–90 KB), jauh di bawah batas payload Cloud Functions (32 MB) dan batas `doPost` GAS.
4. **Verifikasi Firebase Auth ID Token di Pure GAS:** Runtime GAS V8 tidak menyediakan verifikasi kunci publik RSA-SHA256 secara native. Oleh karena itu, apabila menggunakan Firebase Authentication, verifikasi kriptografis ID Token **wajib** dijalankan di Cloud Function `gateway/` (`firebase-admin` `verifyIdToken`), atau gunakan autentikasi internal `AuthService` (salted HMAC-SHA256) bila memakai Mode 1 tanpa Cloud Functions.
