# Dokumentasi API Internal — Employee Attendance Management System

> **Versi Dokumen:** 1.0.0  
> **Mekanisme Transport:** Google Apps Script `google.script.run` Single-Gateway RPC (`apiDispatch`)  
> **Format Data:** JSON serializable object (disertai `correlationId` untuk pelacakan audit)

---

## 1. Pola Gateway & Kontrak Standar

Karena frontend di-host melalui GAS `HtmlService`, seluruh komunikasi client-server menggunakan satu fungsi publik terpusat di `src/Code.gs`:

```javascript
// Pemanggilan dari frontend
google.script.run
  .withSuccessHandler(onSuccess)
  .withFailureHandler(onTransportError)
  .apiDispatch({
    action: "attendance.checkIn",
    token: sessionToken,
    payload: { ... }
  });
```

### 1.1 Envelope Permintaan (*Request Envelope*)
```json
{
  "action": "domain.methodName",
  "token": "opaque_hmac_session_token_or_null_for_login",
  "payload": {
    "key": "value"
  },
  "clientMeta": {
    "platform": "Android Chrome",
    "viewport": "390x844"
  }
}
```

### 1.2 Envelope Respon Sukses (*Success Response*)
```json
{
  "success": true,
  "data": { ... },
  "meta": {
    "correlationId": "9f8c2a1b-3456-4789-9012-abcdef123456",
    "serverTime": "2026-12-25T08:02:15+07:00",
    "pagination": {
      "page": 1,
      "pageSize": 25,
      "totalItems": 120,
      "totalPages": 5
    }
  },
  "error": null
}
```

### 1.3 Envelope Respon Gagal (*Error Response*)
```json
{
  "success": false,
  "data": null,
  "meta": {
    "correlationId": "9f8c2a1b-3456-4789-9012-abcdef123456",
    "serverTime": "2026-12-25T08:02:15+07:00"
  },
  "error": {
    "code": "OUTSIDE_GEOFENCE",
    "message": "Lokasi Anda berada 245 meter dari Kantor Pusat (batas radius: 100 meter).",
    "details": {
      "distanceMeters": 245,
      "allowedRadiusMeters": 100
    }
  }
}
```

### 1.4 Kode Error Kanonik
| Kode Error | Makna | Konteks Penggunaan |
| :--- | :--- | :--- |
| `VALIDATION_ERROR` | Payload tidak valid / kolom wajib kosong | Input middleware |
| `UNAUTHORIZED` | Token hilang, kedaluwarsa, atau tidak sah | `AuthMiddleware` |
| `FORBIDDEN` | Role/Permission tidak mencukupi atau akses IDOR | `RbacMiddleware` / ownership check |
| `RATE_LIMITED` | Terlalu banyak permintaan / percobaan login gagal | `RateLimitMiddleware` |
| `ACCOUNT_LOCKED` | Akun terkunci sementara atau dinonaktifkan | `AuthService` |
| `NOT_FOUND` | Entitas dengan UUID terkait tidak ditemukan | `Repository` / `Service` |
| `CONFLICT` | Duplikasi unik (email, NIK, check-in ganda, tumpang tindih cuti) | `Service` |
| `OUTSIDE_GEOFENCE` | Jarak koordinat melebihi `radius_meters` | `GeoService` |
| `GPS_LOW_ACCURACY` | Nilai `accuracy` GPS klien melebihi ambang batas `Settings` | `GeoService` |
| `LOCK_TIMEOUT` | Server sibuk, gagal memperoleh `ScriptLock` | `LockUtil` |
| `INTERNAL_ERROR` | Kesalahan tak terduga server (detail sensitif disembunyikan) | Global error handler |

---

## 2. Daftar Endpoint Berdasarkan Modul

### 2.1 Autentikasi & Sesi (`auth.*`)

| Action | Role/Permission | Payload Utama | Deskripsi & Validasi Backend |
| :--- | :--- | :--- | :--- |
| `auth.login` | Publik (Rate-limited) | `username`, `password` | Verifikasi hash sandi + salt, cek status `ACTIVE`/`locked_until`, terbitkan token sesi di `CacheService`, catat `AuditLogs`. |
| `auth.logout` | Authenticated | *(dari token)* | Menghapus token sesi dari `CacheService`, mencatat `AUTH_LOGOUT`. |
| `auth.getSession` | Authenticated | *(dari token)* | Mengembalikan profil ringkas user, `roleCode` (`ADMIN`/`EMPLOYEE`), daftar `permissions`, dan `serverTime`. |
| `auth.changePassword` | `auth:change_password` | `currentPassword`, `newPassword` | Validasi sandi lama, kebijakan kompleksitas sandi baru, regenerasi salt & hash, reset `must_change_password`. |

---

### 2.2 Operasional Karyawan — Self-Service (`employee.*` / `attendance.*` / `leave.*` / `correction.*`)

> **Aturan Mutlak:** Seluruh endpoint ini mengambil `employeeId` dari sesi server (`ctx.session.employeeId`).

#### A. Dashboard & Jadwal Pribadi
| Action | Permission | Payload | Respon Utama |
| :--- | :--- | :--- | :--- |
| `attendance.getTodayStatus` | `attendance:read_self` | `{}` | Jadwal & kantor hari ini, status hari libur, record absensi hari ini (apakah sudah check-in/check-out), daftar kantor aktif yang diizinkan. |
| `attendance.getMyHistory` | `attendance:read_self` | `startDate`, `endDate`, `status?`, `page?`, `pageSize?` | Riwayat absensi pribadi terpaginasi + ringkasan bulan berjalan (`present`, `late`, `onLeave`, `totalWorkMinutes`). |
| `schedule.getMySchedule` | `schedule:read_self` | `startDate`, `endDate` | Jadwal shift pribadi + hari libur dalam rentang tanggal. |

#### B. Check-In & Check-Out
| Action | Permission | Payload | Validasi Backend & Efek |
| :--- | :--- | :--- | :--- |
| `attendance.checkIn` | `attendance:checkin` | `officeId`, `latitude`, `longitude`, `accuracyMeters`, `photoBase64` | 1. Cek karyawan `ACTIVE`/`PROBATION`.<br>2. Cek belum check-in di tanggal kerja aktif.<br>3. Validasi tipe & ukuran `photoBase64` (JPEG/PNG <= 500 KB).<br>4. Hitung jarak Haversine ke `officeId` & cek `accuracyMeters <= MAX_GPS_ACCURACY_METERS`.<br>5. Upload foto ke Drive -> acquire `ScriptLock` -> simpan row `Attendance` (timestamp server + status `PRESENT`/`LATE` + `late_minutes`) + `AuditLogs`. |
| `attendance.checkOut` | `attendance:checkout` | `officeId`, `latitude`, `longitude`, `accuracyMeters`, `photoBase64` | 1. Cari record check-in terbuka (hari ini atau *overnight shift* H-1).<br>2. Validasi belum check-out.<br>3. Validasi geofence & akurasi GPS.<br>4. Upload foto pulang ke Drive -> acquire `ScriptLock` -> update `checkout_time`, `work_duration_minutes`, `early_leave_minutes` + `AuditLogs`. |

**Contoh Payload `attendance.checkIn`:**
```json
{
  "action": "attendance.checkIn",
  "token": "v1.9c1f...hmac...",
  "payload": {
    "officeId": "3f9a1c20-8a11-4b22-9c33-112233445566",
    "latitude": -6.208763,
    "longitude": 106.845599,
    "accuracyMeters": 18.5,
    "photoBase64": "data:image/jpeg;base64,/9j/4AAQSkZJRg..."
  }
}
```

#### C. Pengajuan Izin/Cuti & Koreksi Pribadi
| Action | Permission | Payload | Validasi Backend |
| :--- | :--- | :--- | :--- |
| `leave.create` | `leave:create_self` | `leaveType`, `startDate`, `endDate`, `reason`, `attachmentBase64?`, `attachmentFileName?` | Validasi `endDate >= startDate`, cek tumpang tindih dengan izin lain, hitung `totalDays` efektif (exclude `Holidays`), simpan lampiran ke Drive jika ada, set `status = "PENDING"`. |
| `leave.listMy` | `leave:read_self` | `status?`, `page?`, `pageSize?` | Mengembalikan pengajuan milik `session.employeeId`. |
| `leave.cancel` | `leave:cancel_self` | `leaveId` | Hanya boleh jika pemilik cocok dan `status === "PENDING"`. |
| `correction.create` | `correction:create_self` | `targetDate`, `correctionType`, `requestedCheckinTime?`, `requestedCheckoutTime?`, `requestedOfficeId?`, `reason`, `evidenceBase64?` | Cek `targetDate` dalam batas `MAX_CORRECTION_LOOKBACK_DAYS` dan `<= today`, validasi jenis koreksi vs jam yang diajukan, set `status = "PENDING"`. |
| `correction.listMy` | `correction:read_self` | `status?`, `page?`, `pageSize?` | Mengembalikan pengajuan koreksi milik `session.employeeId`. |
| `correction.cancel` | `correction:cancel_self` | `correctionId` | Hanya boleh jika pemilik cocok dan `status === "PENDING"`. |

---

### 2.3 Akses File Terotorisasi (`files.*`)

| Action | Permission | Payload | Validasi Backend |
| :--- | :--- | :--- | :--- |
| `files.getPreview` | `attendance:read_self` atau `admin:attendance:read_all` | `fileId`, `contextType` (`ATTENDANCE`/`LEAVE`/`CORRECTION`), `entityId` | Verifikasi `fileId` benar-benar tertaut ke `entityId`. Jika role `EMPLOYEE`, wajib cocok `entity.employee_id === session.employeeId`. Mengembalikan `{ mimeType, dataUri }`. |

---

### 2.4 Administrasi Sistem — Khusus `ADMIN` (`admin.*`)

Seluruh endpoint `admin.*` wajib melewati `RbacMiddleware` dengan role `ADMIN` dan permission spesifik.

#### A. Dashboard & Monitoring Kehadiran
| Action | Permission | Payload | Deskripsi |
| :--- | :--- | :--- | :--- |
| `admin.dashboard.summary` | `admin:dashboard:read` | `date?`, `departmentId?`, `officeId?` | Statistik hari ini: total aktif, hadir tepat waktu, terlambat, izin/cuti, belum absen, jumlah pengajuan `PENDING`. |
| `admin.attendance.list` | `admin:attendance:read_all` | `startDate`, `endDate`, `employeeId?`, `departmentId?`, `officeId?`, `status?`, `page?`, `pageSize?` | Daftar kehadiran seluruh karyawan dengan detail jarak, keterlambatan, dan ID foto. |
| `admin.attendance.upsertManual` | `admin:attendance:write` | `employeeId`, `attendanceDate`, `officeId`, `shiftId`, `checkinTime?`, `checkoutTime?`, `status`, `notes` | Input/ubah manual oleh Admin. Wajib `notes`, mencatat diff `before_json`/`after_json` ke `AuditLogs`. |

#### B. Manajemen Karyawan, Akun & Departemen
| Action | Permission | Payload | Deskripsi |
| :--- | :--- | :--- | :--- |
| `admin.employees.list` | `admin:employees:read` | `search?`, `departmentId?`, `employmentStatus?`, `page?`, `pageSize?` | Daftar karyawan + status akun tertaut (tanpa `password_hash`/`salt`). |
| `admin.employees.create` | `admin:employees:write` | `employeeCode`, `fullName`, `email`, `phone?`, `departmentId`, `defaultOfficeId`, `defaultShiftId`, `jobTitle`, `joinDate`, `createUserAccount?`, `roleCode?`, `initialPassword?` | Validasi keunikan `employeeCode` & `email`, validasi FK departemen/kantor/shift. Opsional membuat akun `Users` secara atomik dengan `must_change_password = TRUE`. |
| `admin.employees.update` | `admin:employees:write` | `id`, *(field update)* | Pembaruan data karyawan dengan validasi FK. |
| `admin.users.resetPassword` | `admin:users:manage` | `userId`, `temporaryPassword` | Set sandi sementara baru (salted hash), set `must_change_password = TRUE`, reset counter gagal login, invalidasi sesi aktif user terkait. |
| `admin.users.updateStatusAndRole` | `admin:users:manage` | `userId`, `status?`, `roleCode?` | Mengubah status akun (`ACTIVE`/`LOCKED`/`INACTIVE`) atau role (`ADMIN`/`EMPLOYEE`). Menolak jika akan menonaktifkan/menurunkan satu-satunya `ADMIN` aktif. |
| `admin.departments.list` / `save` | `admin:departments:manage` | `id?`, `code`, `name`, `headEmployeeId?`, `description?`, `isActive` | CRUD departemen + invalidasi cache. |

#### C. Konfigurasi Kantor (GPS/Radius), Shift, Jadwal & Hari Libur
| Action | Permission | Payload | Deskripsi |
| :--- | :--- | :--- | :--- |
| `admin.offices.list` / `save` | `admin:offices:manage` | `id?`, `code`, `name`, `address`, `latitude`, `longitude`, `radiusMeters`, `timezone`, `isActive` | Validasi koordinat (`-90..90`, `-180..180`) & radius (`10..5000` m) + invalidasi cache `Offices`. |
| `admin.shifts.list` / `save` | `admin:shifts:manage` | `id?`, `code`, `name`, `startTime`, `endTime`, `gracePeriodMinutes`, `earlyCheckoutToleranceMinutes`, `breakDurationMinutes`, `isActive` | Hitung `isOvernight` otomatis jika `endTime < startTime` + invalidasi cache `Shifts`. |
| `admin.schedules.list` | `admin:schedules:manage` | `startDate`, `endDate`, `employeeId?`, `departmentId?` | Menampilkan jadwal kerja dalam rentang tanggal. |
| `admin.schedules.bulkAssign` | `admin:schedules:manage` | `employeeIds[]`, `startDate`, `endDate`, `shiftId`, `officeId`, `scheduleType`, `excludeHolidays` | Mengisi/menimpa jadwal untuk banyak karyawan sekaligus dalam `ScriptLock`. |
| `admin.holidays.list` / `save` / `delete` | `admin:holidays:manage` | `id?`, `holidayDate`, `name`, `holidayType`, `appliesToAllOffices`, `officeId?` | Mengelola kalender libur + invalidasi cache `Holidays`. |

#### D. Persetujuan Izin & Koreksi
| Action | Permission | Payload | Deskripsi |
| :--- | :--- | :--- | :--- |
| `admin.leave.listPending` / `listAll` | `admin:leave:review` | `status?`, `startDate?`, `endDate?`, `page?`, `pageSize?` | Daftar pengajuan izin/cuti karyawan. |
| `admin.leave.review` | `admin:leave:review` | `leaveId`, `decision` (`APPROVED`/`REJECTED`), `reviewNotes?` | Jika `APPROVED`, update `LeaveRequests` dan sinkronkan status `ON_LEAVE` pada tanggal kerja efektif di `Attendance` dalam `ScriptLock`. |
| `admin.correction.listPending` / `listAll` | `admin:correction:review` | `status?`, `startDate?`, `endDate?`, `page?`, `pageSize?` | Daftar pengajuan koreksi absensi. |
| `admin.correction.review` | `admin:correction:review` | `correctionId`, `decision` (`APPROVED`/`REJECTED`), `reviewNotes?` | Jika `APPROVED`, mutasi atomik `AttendanceCorrections` + `Attendance` (status `CORRECTED`, hitung ulang durasi & telat) + catat diff ke `AuditLogs`. |

#### E. Laporan, Audit Log & Konfigurasi Sistem
| Action | Permission | Payload | Deskripsi |
| :--- | :--- | :--- | :--- |
| `admin.reports.monthlySummary` | `admin:reports:export` | `year`, `month`, `departmentId?`, `officeId?` | Rekap agregat per karyawan: hari kerja, hadir, telat (frekuensi & total menit), pulang awal, izin, sakit, cuti, alpha. |
| `admin.reports.exportCsv` / `exportPrintHtml` | `admin:reports:export` | `year`, `month`, `departmentId?` | Menghasilkan konten CSV (dengan sanitasi *CSV formula injection*) atau HTML siap cetak dari `src/templates/attendance-report-print.html`. |
| `admin.audit.list` | `admin:audit:read` | `startDate`, `endDate`, `actorUserId?`, `action?`, `status?`, `page?`, `pageSize?` | Membaca jejak audit sistem. |
| `admin.settings.list` / `updateBulk` | `admin:settings:manage` | `settings: [{ key, value }]` | Memperbarui parameter operasional di sheet `Settings` + invalidasi cache. |
