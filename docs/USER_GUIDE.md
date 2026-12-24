# Panduan Penggunaan — Employee Attendance Management System

Dokumen ini merupakan panduan operasional harian untuk kedua peran resmi sistem: **Administrator (`ADMIN`)** dan **Karyawan (`EMPLOYEE`)**.

---

## Bagian A: Panduan untuk Karyawan (`EMPLOYEE`)

### 1. Masuk ke Aplikasi & Mengubah Kata Sandi Perdana
1. Buka URL Web App perusahaan melalui browser smartphone (Chrome/Safari) atau desktop.
2. Masukkan **Email Perusahaan** dan **Kata Sandi** yang diberikan oleh Admin.
3. Jika Anda baru pertama kali login menggunakan kata sandi sementara, sistem akan meminta Anda mengganti kata sandi (minimal 8 karakter).

### 2. Melakukan Absensi (Check-In & Check-Out)
1. Dari Dashboard, tekan tombol **Check-In Sekarang** (atau menu **Absen** di bilah navigasi bawah smartphone).
2. **Validasi Lokasi GPS:**
   - Izinkan browser mengakses lokasi perangkat (*Allow Location*).
   - Pastikan Anda berada di dalam radius kantor tugas Anda (ditampilkan pada kartu status hijau **Lokasi Valid** dan peta geofence).
   - Jika muncul pesan *Akurasi GPS Terlalu Rendah* atau *Waktu Pencarian Habis*, pindah ke area yang lebih terbuka lalu tekan **Perbarui GPS**.
3. **Swafoto Kamera Depan:**
   - Tekan **Aktifkan Kamera** dan izinkan akses kamera (*Allow Camera*).
   - Posisikan wajah di dalam panduan lingkaran, tekan **Ambil Selfie**.
   - Periksa pratinjau foto (tekan **Ambil Ulang** jika buram).
4. **Konfirmasi Akhir:**
   - Tekan **Kirim Absensi Check-In** (atau **Check-Out** saat pulang), tinjau ringkasan pada dialog konfirmasi, lalu tekan **Kirim**.
   - Waktu absensi dicatat berdasarkan waktu server **WIB (`Asia/Jakarta`)**, bukan jam perangkat.

### 3. Melihat Riwayat Absensi & Jadwal Kerja
- Buka menu **Riwayat Absensi** untuk menyaring catatan kehadiran berdasarkan tanggal atau status, lalu tekan **Lihat** untuk melihat peta koordinat dan foto selfie Anda.
- Buka menu **Jadwal Kerja** untuk melihat penugasan shift 14 hari ke depan beserta kalender hari libur perusahaan.

### 4. Mengajukan Izin/Cuti & Koreksi Absensi
- **Pengajuan Izin & Cuti:** Buka menu **Pengajuan Izin & Cuti** → **Ajukan Izin / Cuti**, pilih jenis (`Cuti Tahunan`, `Sakit`, `Izin Khusus`, `Izin Tanpa Upah`), tanggal mulai–selesai, alasan, dan lampiran opsional (maks. 2 MB).
- **Koreksi Absensi:** Buka menu **Koreksi Absensi** → **Ajukan Koreksi Absensi** apabila lupa check-in/out atau terjadi kendala sinyal GPS di lokasi (mengikuti batas hari mundur yang ditetapkan perusahaan).
- Pengajuan yang masih berstatus **Menunggu** dapat dibatalkan sewaktu-waktu oleh Anda.

---

## Bagian B: Panduan untuk Administrator (`ADMIN`)

### 1. Dashboard Monitoring & Verifikasi Kehadiran
- Halaman **Dashboard Admin** menampilkan ringkasan real-time jumlah karyawan aktif, hadir tepat waktu, terlambat, tidak hadir/belum absen, grafik tren 7/14 hari, dan aktivitas check-in terbaru.
- Buka **Data Kehadiran** untuk memfilter absensi seluruh karyawan, melihat detail lokasi pada peta dan foto selfie terotorisasi, atau melakukan **Input / Koreksi Manual** (wajib disertai catatan alasan untuk audit).

### 2. Pengaturan Master Perusahaan & Multi-Office
1. **Departemen:** Kelola struktur departemen pada menu **Departemen**.
2. **Kantor & Geofence:** Pada menu **Kantor & Geofence**, tambahkan satu atau beberapa lokasi kantor, tentukan koordinat `latitude`/`longitude` (atau gunakan tombol **Ambil Koordinat Lokasi Perangkat Ini**), atur radius toleransi meter (10–5000m), dan tinjau cakupan radius pada peta.
3. **Shift & Toleransi:** Pada menu **Manajemen Shift**, atur jam masuk, jam pulang (mendukung shift malam lintas hari), toleransi keterlambatan (*grace period*), toleransi pulang awal, dan durasi istirahat.
4. **Karyawan & Akun:** Pada menu **Manajemen Karyawan**, daftarkan karyawan dan tetapkan departemen, kantor tugas, serta shift default. Centang **Buat akun login otomatis** untuk langsung menerbitkan akun (`EMPLOYEE`) beserta kata sandi sementara satu kali tampil.
5. **Jadwal & Hari Libur:** Gunakan menu **Jadwal & Hari Libur** untuk menetapkan jadwal massal (*bulk assign*) rotasi shift/kantor serta mengelola hari libur nasional/perusahaan.

### 3. Meninjau Izin, Cuti & Koreksi Absensi
- Buka **Pengajuan Izin & Cuti** atau **Koreksi Absensi**, periksa detail alasan dan lampiran, lalu pilih **Setujui** atau **Tolak** disertai catatan peninjau.
- Persetujuan izin otomatis menandai `ON_LEAVE` pada tanggal kerja efektif; persetujuan koreksi otomatis memperbarui baris `Attendance` menjadi `CORRECTED`.

### 4. Pelaporan, Audit Log & Pemeliharaan Sistem
- **Laporan Kehadiran:** Pilih periode **Bulanan**, **Mingguan**, **Harian**, atau **Rentang Kustom**; saring berdasarkan nama/NIK, departemen, kantor, atau status; lalu unduh **Ekspor Excel (CSV)** atau **Ekspor PDF**.
- **Manajemen Akun:** Kelola role (`ADMIN`/`EMPLOYEE`), buka kunci akun terkunci, atau reset kata sandi pengguna.
- **Audit Logs:** Pantau seluruh peristiwa login, penolakan akses (`DENIED`), dan diff perubahan data (`beforeJson` / `afterJson`).
- **Pengaturan Sistem:** Atur parameter GPS, kebijakan multi-office (`ALLOW_ANY_ACTIVE_OFFICE_CHECKIN`), durasi sesi, kuota sel Google Sheets, serta jalankan **Backup Spreadsheet** atau **Retensi Arsip** manual bila diperlukan.
