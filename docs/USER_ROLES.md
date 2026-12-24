# Peran Pengguna & Matriks Hak Akses — Employee Attendance Management System

> **Versi Dokumen:** 1.0.0  
> **Kebijakan Role:** Sistem secara ketat **hanya memiliki dua role**, yaitu **Admin** (`ADMIN`) dan **Employee** (`EMPLOYEE`). Tidak ada role perantara (seperti Manager/Supervisor/HR terpisah) pada fase ini untuk menjaga kesederhanaan, ketegasan otorisasi, dan konsistensi RBAC.

---

## 1. Definisi Role

| Kode Role | Nama Tampilan | Deskripsi Kewenangan |
| :--- | :--- | :--- |
| `ADMIN` | Administrator | Pemegang otoritas penuh atas manajemen karyawan, akun, kantor & geofence GPS, shift, jadwal kerja, monitoring & rekap kehadiran, persetujuan izin/koreksi, audit log, dan konfigurasi sistem. |
| `EMPLOYEE` | Karyawan | Pengguna operasional harian dengan akses terbatas hanya pada data miliknya sendiri: dashboard pribadi, check-in & check-out berbasis lokasi + selfie, riwayat absensi pribadi, serta pengajuan izin/cuti dan koreksi absensi pribadi. |

---

## 2. Daftar Permission Granular (`Permissions` Sheet)

Setiap fungsi backend dilindungi oleh `RbacMiddleware` yang memeriksa apakah role pengguna memiliki kode izin (*permission code*) tertentu di `RolePermissions`.

### 2.1 Permission Operasional Karyawan (Dimiliki `EMPLOYEE` dan `ADMIN` jika relevan)
| Permission Code | Modul | Deskripsi | `EMPLOYEE` | `ADMIN` |
| :--- | :--- | :--- | :---: | :---: |
| `profile:read_self` | Auth / Profile | Melihat profil & status kepegawaian pribadi | Ya | Ya |
| `auth:change_password` | Auth | Mengubah kata sandi akun sendiri | Ya | Ya |
| `attendance:checkin` | Attendance | Melakukan check-in lokasi + selfie untuk diri sendiri | Ya | Opsional* |
| `attendance:checkout` | Attendance | Melakukan check-out lokasi + selfie untuk diri sendiri | Ya | Opsional* |
| `attendance:read_self` | Attendance | Melihat riwayat & ringkasan absensi pribadi | Ya | Ya |
| `schedule:read_self` | Schedules | Melihat jadwal shift & lokasi kantor pribadi | Ya | Ya |
| `holiday:read` | Holidays | Melihat kalender hari libur perusahaan/nasional | Ya | Ya |
| `office:read_assigned` | Offices | Melihat detail titik koordinat & radius kantor tugasnya | Ya | Ya |
| `leave:create_self` | Leave | Mengajukan izin/cuti/sakit untuk diri sendiri | Ya | Ya |
| `leave:read_self` | Leave | Melihat daftar & status pengajuan izin pribadi | Ya | Ya |
| `leave:cancel_self` | Leave | Membatalkan pengajuan izin pribadi yang masih `PENDING` | Ya | Ya |
| `correction:create_self` | Corrections | Mengajukan koreksi kehadiran untuk diri sendiri | Ya | Ya |
| `correction:read_self` | Corrections | Melihat daftar & status koreksi pribadi | Ya | Ya |
| `correction:cancel_self` | Corrections | Membatalkan koreksi pribadi yang masih `PENDING` | Ya | Ya |

> **\*Catatan:** Admin tetap memiliki profil `Employees` yang terhubung apabila Admin tersebut juga tercatat sebagai karyawan aktif yang melakukan absensi harian; namun secara kebijakan bisnis, kewenangan administratif tetap dipisahkan jelas dari aksi operasional pribadi (*self-service*).

### 2.2 Permission Khusus Administrator (Hanya `ADMIN`)
| Permission Code | Modul | Deskripsi | `EMPLOYEE` | `ADMIN` |
| :--- | :--- | :--- | :---: | :---: |
| `admin:dashboard:read` | Dashboard | Melihat ringkasan kehadiran seluruh karyawan real-time | Tidak | **Ya** |
| `admin:employees:read` | Employees | Melihat daftar seluruh karyawan | Tidak | **Ya** |
| `admin:employees:write` | Employees | Membuat, mengubah, menonaktifkan data karyawan | Tidak | **Ya** |
| `admin:users:manage` | Users | Membuat akun, reset password, kunci/buka kunci akun, ubah role (`ADMIN`/`EMPLOYEE`) | Tidak | **Ya** |
| `admin:departments:manage` | Departments | Mengelola master departemen | Tidak | **Ya** |
| `admin:offices:manage` | Offices | Mengelola lokasi kantor, koordinat GPS, dan radius meter | Tidak | **Ya** |
| `admin:shifts:manage` | Shifts | Mengelola master jam kerja, toleransi telat, overnight shift | Tidak | **Ya** |
| `admin:schedules:manage` | Schedules | Membuat, memperbarui, dan generate jadwal kerja karyawan | Tidak | **Ya** |
| `admin:holidays:manage` | Holidays | Mengelola kalender hari libur | Tidak | **Ya** |
| `admin:attendance:read_all` | Attendance | Melihat seluruh data kehadiran, jarak GPS, dan foto selfie karyawan | Tidak | **Ya** |
| `admin:attendance:write` | Attendance | Mengubah/input manual data kehadiran (tercatat di `AuditLogs`) | Tidak | **Ya** |
| `admin:leave:review` | Leave | Menyetujui (`APPROVE`) atau menolak (`REJECT`) pengajuan izin/cuti | Tidak | **Ya** |
| `admin:correction:review` | Corrections | Menyetujui (`APPROVE`) atau menolak (`REJECT`) koreksi absensi | Tidak | **Ya** |
| `admin:reports:export` | Reports | Mengakses rekap bulanan & mengekspor laporan absensi | Tidak | **Ya** |
| `admin:audit:read` | AuditLogs | Membaca log audit keamanan & perubahan data | Tidak | **Ya** |
| `admin:settings:manage` | Settings | Mengubah parameter konfigurasi operasional sistem | Tidak | **Ya** |

---

## 3. Aturan Isolasi Kepemilikan Data (*Resource Ownership Policy*)

Selain pemeriksaan `role_id` dan `Permissions`, backend menerapkan aturan kepemilikan data ketat:

1. **Resolusi Identitas dari Sesi Server, Bukan Payload Klien:**
   - Untuk seluruh endpoint `EMPLOYEE` (`attendance.checkIn`, `attendance.getMyHistory`, `leave.create`, `correction.create`, `files.getSelfiePreview`), backend **selalu** mengambil `employee_id` dari objek sesi terautentikasi (`ctx.session.employeeId`).
   - Jika payload klien mengirimkan `employee_id` milik orang lain pada endpoint *self-service*, parameter tersebut diabaikan atau ditolak dengan `403 FORBIDDEN` serta dicatat ke `AuditLogs` sebagai anomali otorisasi.
2. **Larangan Persetujuan Diri Sendiri (*Self-Approval Prevention*):**
   - Seorang `ADMIN` yang juga memiliki entri `Employees` tidak diizinkan menyetujui pengajuan izin (`LeaveRequests`) atau koreksi (`AttendanceCorrections`) atas namanya sendiri jika ada Admin lain yang aktif (atau wajib dicatat secara eksplisit dalam `AuditLogs` dengan bendera `SELF_REVIEW` apabila hanya terdapat 1 Admin tunggal di perusahaan).
3. **Proteksi Penghapusan Admin Terakhir:**
   - Sistem menolak permintaan untuk menonaktifkan (`INACTIVE`/`LOCKED`) atau menurunkan role satu-satunya akun `ADMIN` yang tersisa aktif agar perusahaan tidak kehilangan akses administratif (*lockout prevention*).
4. **Proteksi Foto Selfie & Lampiran:**
   - `EMPLOYEE` hanya dapat melihat foto selfie/lampiran yang `employee_id`-nya cocok dengan miliknya sendiri.
   - `ADMIN` dapat melihat seluruh foto selfie/lampiran untuk keperluan verifikasi kehadiran dan audit.

---

## 4. Perbandingan Alur Navigasi UI per Role

```mermaid
flowchart LR
    LOGIN["Halaman Login\n(Semua Pengguna)"] --> AUTH{"Verifikasi Role\noleh Server"}
    AUTH -->|"ROLE = EMPLOYEE"| EMP_SHELL["Employee App Shell"]
    AUTH -->|"ROLE = ADMIN"| ADM_SHELL["Admin App Shell\n(+ Opsional Mode Absen Pribadi)"]

    EMP_SHELL --> E1["Dashboard Pribadi\n(Status hari ini & ringkasan bulan ini)"]
    EMP_SHELL --> E2["Check-In / Check-Out\n(GPS + Kamera Selfie)"]
    EMP_SHELL --> E3["Riwayat Absensi Saya\n(Filter tanggal & status)"]
    EMP_SHELL --> E4["Pengajuan Izin & Koreksi\n(Buat baru & pantau status)"]

    ADM_SHELL --> A1["Dashboard Monitoring\n(Hadir, Telat, Izin, Belum Absen)"]
    ADM_SHELL --> A2["Karyawan, Akun & Departemen"]
    ADM_SHELL --> A3["Kantor, GPS & Radius Geofence"]
    ADM_SHELL --> A4["Shift, Jadwal & Hari Libur"]
    ADM_SHELL --> A5["Data Kehadiran & Persetujuan\n(Izin + Koreksi + Foto)"]
    ADM_SHELL --> A6["Laporan, Audit Log & Pengaturan"]
```
