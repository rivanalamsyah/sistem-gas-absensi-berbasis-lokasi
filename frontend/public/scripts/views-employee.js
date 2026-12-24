/**
 * Seluruh Halaman Role Employee:
 * 1. Employee Dashboard
 * 2. Attendance (Check-In / Check-Out GPS + Kamera Selfie + Konfirmasi)
 * 3. Attendance History (Filter + Pagination + Preview Foto)
 * 4. My Schedule (Jadwal 14 Hari + Hari Libur)
 * 5. Leave Requests (Buat, Daftar, Batalkan)
 * 6. Attendance Corrections (Buat, Daftar, Batalkan)
 */
window.ViewsEmployee = (function () {

  /* ======================================================================
     1. EMPLOYEE DASHBOARD
     ====================================================================== */
  async function renderDashboard(outlet) {
    const res = await ApiClient.call('attendance.getTodayStatus');
    if (!res.success) {
      outlet.innerHTML = UI.errorState(res.error?.message, 'retry-emp-dash');
      document.getElementById('retry-emp-dash')?.addEventListener('click', () => renderDashboard(outlet));
      return;
    }

    const d = res.data;
    if (!d.assignedOffice) {
      outlet.innerHTML = UI.errorState('Kantor penugasan Anda belum diatur atau sedang nonaktif. Hubungi Administrator HR.');
      return;
    }
    const att = d.todayAttendance;
    const hasIn = Boolean(att && att.checkinTime);
    const hasOut = Boolean(att && att.checkoutTime);

    let ctaTitle = 'Anda Belum Check-In Hari Ini';
    let ctaDesc = `Shift ${d.assignedShift.name} (${d.assignedShift.startTime}–${d.assignedShift.endTime}) di ${d.assignedOffice.name}`;
    let ctaBtnText = 'Check-In Sekarang';
    let ctaDisabled = false;

    if (d.holiday) {
      ctaTitle = `Hari Libur: ${d.holiday.name}`;
      ctaDesc = 'Tidak ada kewajiban absensi reguler hari ini.';
      ctaBtnText = 'Absensi Lembur / Libur';
    } else if (att && att.status === 'ON_LEAVE') {
      ctaTitle = 'Status Hari Ini: Izin / Cuti Disetujui';
      ctaDesc = att.notes || 'Anda tercatat sedang izin/cuti pada hari ini.';
      ctaBtnText = 'Lihat Pengajuan';
    } else if (hasIn && !hasOut) {
      ctaTitle = `Sudah Check-In pukul ${UI.formatTime(att.checkinTime)}`;
      ctaDesc = `Lokasi: ${d.assignedOffice.name} (${att.checkinDistanceM}m dari titik kantor) • Jangan lupa Check-Out saat pulang.`;
      ctaBtnText = 'Check-Out Sekarang';
    } else if (hasIn && hasOut) {
      ctaTitle = 'Absensi Hari Ini Lengkap';
      ctaDesc = `Masuk ${UI.formatTime(att.checkinTime)} • Pulang ${UI.formatTime(att.checkoutTime)} • Durasi ${UI.formatDuration(att.workDurationMinutes)}`;
      ctaBtnText = 'Lihat Detail Absensi';
    }

    const historyRows = (d.recentHistory || []).map(r => ({ ...r, officeName: d.assignedOffice.name }));

    outlet.innerHTML = `
      <div class="hero-attendance-card">
        <div style="flex:1;min-width:240px;">
          <div class="row-gap" style="margin-bottom:8px;">
            <span class="badge" style="background:rgba(255,255,255,0.18);color:#fff;border-color:rgba(255,255,255,0.28);">
              ${UI.formatDate(d.todayDate)}
            </span>
            ${att ? UI.statusBadge(att.status) : '<span class="badge" style="background:rgba(255,255,255,0.14);color:#fff;">Menunggu Check-In</span>'}
          </div>
          <h2 style="font-size:21px;font-weight:800;letter-spacing:-0.01em;margin-bottom:6px;">${UI.escapeHtml(ctaTitle)}</h2>
          <p style="font-size:13.5px;color:rgba(255,255,255,0.88);">${UI.escapeHtml(ctaDesc)}</p>
        </div>
        <button type="button" class="btn btn-hero-cta" id="dash-go-attendance" ${ctaDisabled ? 'disabled' : ''}>
          ${AppIcons.get('camera', 18)} ${UI.escapeHtml(ctaBtnText)}
        </button>
      </div>

      <div class="grid-kpi mb-16">
        <div class="kpi-card">
          <div class="kpi-top"><span class="kpi-label">Hadir Bulan Ini</span><div class="kpi-icon green">${AppIcons.get('checkCircle', 18)}</div></div>
          <div class="kpi-value">${d.monthSummary.presentDays} <span style="font-size:14px;font-weight:600;color:var(--color-muted);">hari</span></div>
          <div class="kpi-meta">Tepat waktu &amp; terkoreksi</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-top"><span class="kpi-label">Keterlambatan</span><div class="kpi-icon amber">${AppIcons.get('clock', 18)}</div></div>
          <div class="kpi-value">${d.monthSummary.lateDays} <span style="font-size:14px;font-weight:600;color:var(--color-muted);">kali</span></div>
          <div class="kpi-meta">Toleransi shift ${d.assignedShift.gracePeriodMinutes} menit</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-top"><span class="kpi-label">Total Jam Kerja</span><div class="kpi-icon blue">${AppIcons.get('activity', 18)}</div></div>
          <div class="kpi-value">${UI.formatDuration(d.monthSummary.totalWorkMinutes)}</div>
          <div class="kpi-meta">Akumulasi bulan berjalan</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-top"><span class="kpi-label">Izin / Cuti Disetujui</span><div class="kpi-icon blue">${AppIcons.get('calendar', 18)}</div></div>
          <div class="kpi-value">${d.monthSummary.onLeaveDays} <span style="font-size:14px;font-weight:600;color:var(--color-muted);">hari</span></div>
          <div class="kpi-meta">Pengajuan yang telah disetujui</div>
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-header">
            <div>
              <div class="card-title">Jadwal Kerja Hari Ini</div>
              <div class="card-subtitle">Penugasan shift dan lokasi kantor Anda</div>
            </div>
            <button type="button" class="btn btn-outline btn-sm" id="dash-view-schedule">Lihat 14 Hari</button>
          </div>
          <div class="card-body stack-md">
            <div class="row-between"><span class="text-muted">Shift Kerja</span><strong>${UI.escapeHtml(d.assignedShift.name)} (${d.assignedShift.startTime}–${d.assignedShift.endTime})</strong></div>
            <div class="row-between"><span class="text-muted">Lokasi Kantor</span><strong>${UI.escapeHtml(d.assignedOffice.name)}</strong></div>
            <div class="row-between"><span class="text-muted">Alamat Kantor</span><span style="text-align:right;max-width:260px;">${UI.escapeHtml(d.assignedOffice.address)}</span></div>
            <div class="row-between"><span class="text-muted">Radius Geofencing</span><span class="badge badge-blue">${d.assignedOffice.radiusMeters} meter</span></div>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <div class="card-title">Aksi Cepat Mandiri</div>
              <div class="card-subtitle">Kelola permohonan administrasi kehadiran</div>
            </div>
          </div>
          <div class="card-body stack-sm">
            <button type="button" class="btn btn-outline btn-block" style="justify-content:space-between;" id="quick-leave-btn">
              <span class="row-gap">${AppIcons.get('fileText', 17)} Ajukan Izin / Sakit / Cuti</span>
              ${AppIcons.get('chevronRight', 16)}
            </button>
            <button type="button" class="btn btn-outline btn-block" style="justify-content:space-between;" id="quick-corr-btn">
              <span class="row-gap">${AppIcons.get('edit', 17)} Ajukan Koreksi Absensi</span>
              ${AppIcons.get('chevronRight', 16)}
            </button>
            <button type="button" class="btn btn-outline btn-block" style="justify-content:space-between;" id="quick-hist-btn">
              <span class="row-gap">${AppIcons.get('history', 17)} Lihat Riwayat Absensi Lengkap</span>
              ${AppIcons.get('chevronRight', 16)}
            </button>
          </div>
        </div>
      </div>

      <div class="card mt-16">
        <div class="card-header">
          <div>
            <div class="card-title">Riwayat Kehadiran Terakhir</div>
            <div class="card-subtitle">5 catatan kehadiran terbaru Anda</div>
          </div>
          <button type="button" class="btn btn-ghost btn-sm" id="dash-all-history">Semua Riwayat</button>
        </div>
        ${UI.renderDataTable({
          rows: historyRows,
          columns: [
            { label: 'Tanggal', isMobileTitle: true, render: r => `<strong>${UI.formatDate(r.attendanceDate)}</strong>` },
            { label: 'Check-In', render: r => r.checkinTime ? UI.formatTime(r.checkinTime) : '-' },
            { label: 'Check-Out', render: r => r.checkoutTime ? UI.formatTime(r.checkoutTime) : '-' },
            { label: 'Durasi', render: r => UI.formatDuration(r.workDurationMinutes) },
            { label: 'Status', render: r => UI.statusBadge(r.status) }
          ]
        })}
      </div>
    `;

    document.getElementById('dash-go-attendance').onclick = () => {
      if (att && att.status === 'ON_LEAVE') AppRouter.navigate('leaves');
      else AppRouter.navigate('attendance');
    };
    document.getElementById('dash-view-schedule').onclick = () => AppRouter.navigate('my-schedule');
    document.getElementById('quick-leave-btn').onclick = () => AppRouter.navigate('leaves');
    document.getElementById('quick-corr-btn').onclick = () => AppRouter.navigate('corrections');
    document.getElementById('quick-hist-btn').onclick = () => AppRouter.navigate('attendance-history');
    document.getElementById('dash-all-history').onclick = () => AppRouter.navigate('attendance-history');
  }

  /* ======================================================================
     2. ATTENDANCE PAGE (CHECK-IN / CHECK-OUT GPS + SELFIE)
     ====================================================================== */
  async function renderAttendance(outlet) {
    const res = await ApiClient.call('attendance.getTodayStatus');
    if (!res.success) {
      outlet.innerHTML = UI.errorState(res.error?.message, 'retry-att-page');
      document.getElementById('retry-att-page')?.addEventListener('click', () => renderAttendance(outlet));
      return;
    }

    const d = res.data;
    if (!d.assignedOffice) {
      outlet.innerHTML = UI.errorState('Kantor penugasan Anda belum diatur atau sedang nonaktif. Hubungi Administrator HR.');
      return;
    }
    const att = d.todayAttendance;
    const hasIn = Boolean(att && att.checkinTime);
    const hasOut = Boolean(att && att.checkoutTime);
    const mode = !hasIn ? 'CHECKIN' : !hasOut ? 'CHECKOUT' : 'COMPLETED';

    if (mode === 'COMPLETED') {
      outlet.innerHTML = `
        <div class="card">
          <div class="card-body">
            <div class="state-box">
              <div class="state-icon" style="background:var(--color-success-bg);color:var(--color-success);">
                ${AppIcons.get('checkCircle', 28)}
              </div>
              <div class="state-title">Absensi Hari Ini Telah Selesai</div>
              <div class="state-desc">
                Anda sudah melakukan Check-In pukul <strong>${UI.formatTime(att.checkinTime)}</strong> dan Check-Out pukul <strong>${UI.formatTime(att.checkoutTime)}</strong> dengan total durasi kerja <strong>${UI.formatDuration(att.workDurationMinutes)}</strong>.
              </div>
              <div class="row-gap mt-12">
                <button type="button" class="btn btn-primary" id="att-done-hist">Lihat Riwayat Absensi</button>
                <button type="button" class="btn btn-outline" id="att-done-dash">Kembali ke Dashboard</button>
              </div>
            </div>
          </div>
        </div>
      `;
      document.getElementById('att-done-hist').onclick = () => AppRouter.navigate('attendance-history');
      document.getElementById('att-done-dash').onclick = () => AppRouter.navigate('employee-dashboard');
      return;
    }

    let selectedOffice = d.assignedOffice;
    let currentCoords = null;
    let capturedPhoto = null;
    let cameraActive = false;

    outlet.innerHTML = `
      <div class="card mb-16">
        <div class="card-body row-between">
          <div>
            <div class="row-gap">
              <span class="badge ${mode === 'CHECKIN' ? 'badge-blue' : 'badge-green'}">
                ${mode === 'CHECKIN' ? 'Sesi Check-In Masuk' : 'Sesi Check-Out Pulang'}
              </span>
              <span class="text-muted">${UI.formatDate(d.todayDate)}</span>
            </div>
            <h2 style="font-size:18px;font-weight:800;color:var(--color-navy);margin-top:6px;">
              ${mode === 'CHECKIN' ? 'Konfirmasi Lokasi & Swafoto Masuk' : 'Konfirmasi Lokasi & Swafoto Pulang'}
            </h2>
            <p class="text-muted">Shift: ${UI.escapeHtml(d.assignedShift.name)} (${d.assignedShift.startTime}–${d.assignedShift.endTime})</p>
          </div>
          <div style="min-width:220px;">
            <label class="form-label" for="att-office-select">Lokasi Kantor Tugas</label>
            <select id="att-office-select" class="form-control" ${(mode === 'CHECKOUT' || !d.settings.allowAnyActiveOfficeCheckin) ? 'disabled' : ''}>
              ${d.offices.map(o => `<option value="${o.id}" ${o.id === selectedOffice.id ? 'selected' : ''}>${UI.escapeHtml(o.name)} (${o.radiusMeters}m)</option>`).join('')}
            </select>
            ${!d.settings.allowAnyActiveOfficeCheckin ? '<span class="form-hint">Dikunci ke kantor tugas Anda</span>' : ''}
          </div>
        </div>
      </div>

      <div class="grid-attendance">
        <!-- KOLOM 1: VALIDASI LOKASI GPS -->
        <div class="card">
          <div class="card-header">
            <div>
              <div class="card-title">1. Validasi Lokasi GPS</div>
              <div class="card-subtitle">Pastikan izin lokasi aktif dan Anda berada dalam radius kantor</div>
            </div>
            <button type="button" class="btn btn-outline btn-sm" id="btn-refresh-gps">
              ${AppIcons.get('refresh', 14)} Perbarui GPS
            </button>
          </div>
          <div class="card-body stack-md">
            <div class="geofence-box" id="gps-status-box">
              <div class="row-between">
                <strong id="gps-status-title" style="font-size:14px;">Memeriksa izin lokasi...</strong>
                <span id="gps-status-badge" class="badge badge-gray">Menunggu</span>
              </div>
              <p id="gps-status-desc" class="text-muted">Mohon izinkan akses lokasi pada browser Anda.</p>
            </div>

            <div class="stack-sm" style="font-size:13px;">
              <div class="row-between"><span class="text-muted">Kantor Tujuan</span><strong id="geo-office-name">${UI.escapeHtml(selectedOffice.name)}</strong></div>
              <div class="row-between"><span class="text-muted">Koordinat Anda</span><span id="geo-user-coords" class="text-mono">-</span></div>
              <div class="row-between"><span class="text-muted">Akurasi GPS</span><span id="geo-accuracy">-</span></div>
              <div class="row-between"><span class="text-muted">Jarak ke Kantor</span><strong id="geo-distance">-</strong></div>
              <div class="row-between"><span class="text-muted">Batas Radius Diizinkan</span><span id="geo-radius">${selectedOffice.radiusMeters} meter</span></div>
            </div>

            <div id="att-map-preview" style="margin-top:4px;"></div>
          </div>
        </div>

        <!-- KOLOM 2: KAMERA DEPAN & SWAFOTO -->
        <div class="card">
          <div class="card-header">
            <div>
              <div class="card-title">2. Swafoto Verifikasi Kamera Depan</div>
              <div class="card-subtitle">Wajah terlihat jelas tanpa masker/kacamata gelap</div>
            </div>
            <span id="cam-status-badge" class="badge badge-gray">Kamera Siap</span>
          </div>
          <div class="card-body stack-md">
            <div class="camera-stage" id="camera-stage">
              <video id="att-video" class="mirror app-hidden" autoplay playsinline muted></video>
              <img id="att-photo-preview" class="app-hidden" alt="Pratinjau foto selfie" />
              <div id="att-cam-placeholder" class="state-box" style="padding:20px;">
                <div class="state-icon">${AppIcons.get('camera', 24)}</div>
                <div class="state-title" id="cam-placeholder-title">Kamera Belum Diaktifkan</div>
                <div class="state-desc" id="cam-placeholder-desc">Klik tombol "Aktifkan Kamera" di bawah untuk memulai pratinjau kamera depan.</div>
              </div>
              <div id="cam-face-guide" class="camera-overlay-guide app-hidden"></div>
            </div>

            <div class="row-gap" id="camera-controls">
              <button type="button" class="btn btn-secondary" style="flex:1;" id="btn-start-camera">
                ${AppIcons.get('camera', 16)} Aktifkan Kamera
              </button>
              <button type="button" class="btn btn-primary app-hidden" style="flex:1;" id="btn-capture-photo">
                ${AppIcons.get('camera', 16)} Ambil Selfie
              </button>
              <button type="button" class="btn btn-outline app-hidden" style="flex:1;" id="btn-retake-photo">
                ${AppIcons.get('refresh', 16)} Ambil Ulang
              </button>
            </div>

            <div style="border-top:1px solid var(--color-border);padding-top:14px;">
              <button type="button" class="btn btn-primary btn-lg btn-block" id="btn-submit-attendance" disabled>
                ${AppIcons.get('checkCircle', 18)}
                ${mode === 'CHECKIN' ? 'Kirim Absensi Check-In' : 'Kirim Absensi Check-Out'}
              </button>
              <p class="form-hint" style="text-align:center;margin-top:8px;">
                Validasi akhir jarak GPS dan waktu server tetap diverifikasi oleh backend.
              </p>
            </div>
          </div>
        </div>
      </div>
    `;

    const officeSelect = document.getElementById('att-office-select');
    const gpsBox = document.getElementById('gps-status-box');
    const gpsTitle = document.getElementById('gps-status-title');
    const gpsBadge = document.getElementById('gps-status-badge');
    const gpsDesc = document.getElementById('gps-status-desc');
    const videoEl = document.getElementById('att-video');
    const previewEl = document.getElementById('att-photo-preview');
    const placeholderEl = document.getElementById('att-cam-placeholder');
    const faceGuideEl = document.getElementById('cam-face-guide');
    const submitBtn = document.getElementById('btn-submit-attendance');

    function evaluateReadiness() {
      const hasValidLoc = currentCoords &&
        GeoCamera.calculateDistanceMeters(currentCoords.latitude, currentCoords.longitude, selectedOffice.latitude, selectedOffice.longitude) <= selectedOffice.radiusMeters &&
        currentCoords.accuracyMeters <= d.settings.maxGpsAccuracyMeters;
      submitBtn.disabled = !(hasValidLoc && capturedPhoto);
    }

    function updateLocationUI() {
      document.getElementById('geo-office-name').textContent = selectedOffice.name;
      document.getElementById('geo-radius').textContent = `${selectedOffice.radiusMeters} meter`;
      MapVisualizer.render('att-map-preview', {
        officeName: selectedOffice.name,
        officeLat: selectedOffice.latitude,
        officeLng: selectedOffice.longitude,
        radiusMeters: selectedOffice.radiusMeters,
        userLat: currentCoords ? currentCoords.latitude : null,
        userLng: currentCoords ? currentCoords.longitude : null,
        height: '190px'
      });
      if (!currentCoords) {
        evaluateReadiness();
        return;
      }
      const dist = GeoCamera.calculateDistanceMeters(currentCoords.latitude, currentCoords.longitude, selectedOffice.latitude, selectedOffice.longitude);
      const accOk = currentCoords.accuracyMeters <= d.settings.maxGpsAccuracyMeters;
      const inRadius = dist <= selectedOffice.radiusMeters;

      document.getElementById('geo-user-coords').textContent = `${currentCoords.latitude}, ${currentCoords.longitude}`;
      document.getElementById('geo-accuracy').textContent = `± ${currentCoords.accuracyMeters} meter`;
      document.getElementById('geo-distance').textContent = `${dist} meter`;

      gpsBox.classList.remove('valid', 'invalid');
      if (!accOk) {
        gpsBox.classList.add('invalid');
        gpsTitle.textContent = 'Akurasi GPS Terlalu Rendah';
        gpsBadge.className = 'badge badge-amber';
        gpsBadge.textContent = 'Akurasi Rendah';
        gpsDesc.textContent = `Akurasi saat ini ±${currentCoords.accuracyMeters}m (batas maksimal ${d.settings.maxGpsAccuracyMeters}m).`;
      } else if (inRadius) {
        gpsBox.classList.add('valid');
        gpsTitle.textContent = 'Lokasi Valid — Di Dalam Radius Kantor';
        gpsBadge.className = 'badge badge-green';
        gpsBadge.textContent = `${dist}m / ${selectedOffice.radiusMeters}m`;
        gpsDesc.textContent = 'Koordinat Anda berada dalam area geofencing yang diizinkan.';
      } else {
        gpsBox.classList.add('invalid');
        gpsTitle.textContent = 'Di Luar Radius Kantor';
        gpsBadge.className = 'badge badge-red';
        gpsBadge.textContent = `${dist}m (Maks ${selectedOffice.radiusMeters}m)`;
        gpsDesc.textContent = `Anda berjarak ${dist - selectedOffice.radiusMeters}m di luar batas radius ${selectedOffice.name}.`;
      }
      evaluateReadiness();
    }

    async function detectLocation() {
      gpsBox.classList.remove('valid', 'invalid');
      gpsTitle.textContent = 'Mengambil titik koordinat GPS...';
      gpsBadge.className = 'badge badge-blue';
      gpsBadge.textContent = 'Memindai';
      gpsDesc.textContent = 'Mohon tunggu sebentar.';
      try {
        currentCoords = await GeoCamera.getCurrentLocation();
        updateLocationUI();
      } catch (err) {
        currentCoords = null;
        gpsBox.classList.add('invalid');
        gpsTitle.textContent = 'Akses Lokasi Gagal / Ditolak';
        gpsBadge.className = 'badge badge-red';
        gpsBadge.textContent = 'Izin Ditolak';
        gpsDesc.textContent = err.message;
        evaluateReadiness();
      }
    }

    officeSelect.onchange = () => {
      selectedOffice = d.offices.find(o => o.id === officeSelect.value) || selectedOffice;
      updateLocationUI();
    };

    document.getElementById('btn-refresh-gps').onclick = detectLocation;

    // Camera handlers
    const btnStart = document.getElementById('btn-start-camera');
    const btnCapture = document.getElementById('btn-capture-photo');
    const btnRetake = document.getElementById('btn-retake-photo');
    const camBadge = document.getElementById('cam-status-badge');

    async function activateCamera() {
      capturedPhoto = null;
      previewEl.classList.add('app-hidden');
      try {
        await GeoCamera.startFrontCamera(videoEl);
        cameraActive = true;
        placeholderEl.classList.add('app-hidden');
        videoEl.classList.remove('app-hidden');
        faceGuideEl.classList.remove('app-hidden');
        btnStart.classList.add('app-hidden');
        btnRetake.classList.add('app-hidden');
        btnCapture.classList.remove('app-hidden');
        camBadge.className = 'badge badge-blue';
        camBadge.textContent = 'Kamera Aktif';
      } catch (err) {
        cameraActive = false;
        document.getElementById('cam-placeholder-title').textContent = 'Kamera Tidak Tersedia';
        document.getElementById('cam-placeholder-desc').textContent = 'Pastikan izin kamera browser aktif dan perangkat memiliki kamera depan.';
        camBadge.className = 'badge badge-red';
        camBadge.textContent = 'Izin/Hardware Gagal';
      }
      evaluateReadiness();
    }

    btnStart.onclick = activateCamera;

    btnCapture.onclick = () => {
      if (!cameraActive) return;
      capturedPhoto = GeoCamera.captureSelfieFromVideo(videoEl);
      GeoCamera.stopCamera();
      cameraActive = false;
      videoEl.classList.add('app-hidden');
      faceGuideEl.classList.add('app-hidden');
      previewEl.src = capturedPhoto;
      previewEl.classList.remove('app-hidden');
      btnCapture.classList.add('app-hidden');
      btnRetake.classList.remove('app-hidden');
      camBadge.className = 'badge badge-green';
      camBadge.textContent = 'Selfie Siap';
      evaluateReadiness();
    };

    btnRetake.onclick = activateCamera;

    const attemptIdempotencyKey = ApiClient.generateIdempotencyKey();

    submitBtn.onclick = async () => {
      const dist = GeoCamera.calculateDistanceMeters(currentCoords.latitude, currentCoords.longitude, selectedOffice.latitude, selectedOffice.longitude);
      const confirmed = await UI.confirm({
        title: mode === 'CHECKIN' ? 'Konfirmasi Check-In Kehadiran' : 'Konfirmasi Check-Out Pulang',
        confirmText: mode === 'CHECKIN' ? 'Kirim Check-In' : 'Kirim Check-Out',
        detailsHtml: `
          <div style="display:flex;gap:12px;align-items:center;padding:12px;border-radius:var(--radius-md);background:var(--color-bg);border:1px solid var(--color-border);">
            <img src="${capturedPhoto}" alt="Selfie" style="width:72px;height:54px;object-fit:cover;border-radius:8px;border:1px solid var(--color-border);" />
            <div style="font-size:12.5px;line-height:1.5;">
              <div><strong>${UI.escapeHtml(selectedOffice.name)}</strong></div>
              <div class="text-muted">Jarak: <strong>${dist}m</strong> (batas ${selectedOffice.radiusMeters}m)</div>
              <div class="text-muted">Waktu perangkat: ${new Date().toLocaleTimeString('id-ID')}</div>
            </div>
          </div>
        `,
        message: 'Pastikan foto selfie dan lokasi Anda sudah benar sebelum mencatat absensi.'
      });
      if (!confirmed) return;

      submitBtn.disabled = true;
      submitBtn.textContent = 'Mengirim Absensi...';
      const action = mode === 'CHECKIN' ? 'attendance.checkIn' : 'attendance.checkOut';
      const submitRes = await ApiClient.call(action, {
        idempotencyKey: attemptIdempotencyKey,
        officeId: selectedOffice.id,
        latitude: currentCoords.latitude,
        longitude: currentCoords.longitude,
        accuracyMeters: currentCoords.accuracyMeters,
        clientTimestamp: new Date().toISOString(),
        photoBase64: capturedPhoto
      });

      if (submitRes.success) {
        UI.toast(mode === 'CHECKIN' ? 'Check-In berhasil dicatat oleh server.' : 'Check-Out berhasil dicatat. Terima kasih atas kerja Anda hari ini.', 'success');
        AppRouter.navigate('employee-dashboard');
      } else {
        UI.toast(submitRes.error?.message || 'Gagal mencatat absensi.', 'error');
        submitBtn.disabled = false;
        submitBtn.innerHTML = `${AppIcons.get('checkCircle', 18)} ${mode === 'CHECKIN' ? 'Kirim Absensi Check-In' : 'Kirim Absensi Check-Out'}`;
      }
    };

    // Auto-trigger location scan on open
    detectLocation();
  }

  /* ======================================================================
     3. ATTENDANCE HISTORY (EMPLOYEE)
     ====================================================================== */
  async function renderHistory(outlet) {
    let page = 1;
    let filters = { startDate: '', endDate: '', status: '' };

    outlet.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <div class="card-title">Riwayat Kehadiran Saya</div>
            <div class="card-subtitle">Filter catatan check-in, check-out, dan status keterlambatan</div>
          </div>
          <div class="filter-bar">
            <input type="date" id="hist-start" class="form-control" title="Dari Tanggal" />
            <input type="date" id="hist-end" class="form-control" title="Sampai Tanggal" />
            <select id="hist-status" class="form-control">
              <option value="">Semua Status</option>
              <option value="PRESENT">Hadir</option>
              <option value="LATE">Terlambat</option>
              <option value="CORRECTED">Dikoreksi</option>
              <option value="ON_LEAVE">Izin / Cuti</option>
            </select>
            <button type="button" class="btn btn-primary btn-sm" id="hist-apply">Terapkan</button>
          </div>
        </div>
        <div id="hist-table-slot"></div>
      </div>
    `;

    async function load() {
      const slot = document.getElementById('hist-table-slot');
      slot.innerHTML = '<div class="card-body"><div class="skeleton" style="height:180px;"></div></div>';
      const res = await ApiClient.call('attendance.getMyHistory', { ...filters, page, pageSize: 8 });
      if (!res.success) {
        slot.innerHTML = UI.errorState(res.error?.message);
        return;
      }
      slot.innerHTML = UI.renderDataTable({
        rows: res.data.items,
        pagination: res.meta.pagination,
        emptyTitle: 'Belum Ada Riwayat',
        emptyDesc: 'Tidak ditemukan catatan absensi pada filter yang dipilih.',
        columns: [
          { label: 'Tanggal', isMobileTitle: true, render: r => `<strong>${UI.formatDate(r.attendanceDate)}</strong><div class="text-muted">${UI.escapeHtml(r.officeName)}</div>` },
          { label: 'Check-In', render: r => r.checkinTime ? `${UI.formatTime(r.checkinTime)} <span class="text-muted">(${r.checkinDistanceM ?? '-'}m)</span>` : '-' },
          { label: 'Check-Out', render: r => r.checkoutTime ? `${UI.formatTime(r.checkoutTime)} <span class="text-muted">(${r.checkoutDistanceM ?? '-'}m)</span>` : '<span class="text-muted">Belum</span>' },
          { label: 'Durasi Kerja', render: r => UI.formatDuration(r.workDurationMinutes) },
          { label: 'Status', render: r => `${UI.statusBadge(r.status)} ${r.lateMinutes > 0 ? `<div class="text-muted">+${r.lateMinutes}m</div>` : ''}` },
          {
            label: 'Detail',
            render: r => `<button type="button" class="btn btn-outline btn-sm" data-att-detail="${r.id}">${AppIcons.get('eye', 14)} Lihat</button>`
          }
        ]
      });

      UI.bindPagination(slot, (newPage) => { page = newPage; load(); });
      slot.querySelectorAll('[data-att-detail]').forEach(btn => {
        btn.onclick = async () => {
          const row = res.data.items.find(x => x.id === btn.getAttribute('data-att-detail'));
          if (!row) return;
          const [pIn, pOut, todayRes] = await Promise.all([
            row.checkinPhotoFileId ? ApiClient.call('files.getPreview', { fileId: row.checkinPhotoFileId }) : Promise.resolve(null),
            row.checkoutPhotoFileId ? ApiClient.call('files.getPreview', { fileId: row.checkoutPhotoFileId }) : Promise.resolve(null),
            ApiClient.call('attendance.getTodayStatus')
          ]);
          const off = (todayRes?.data?.offices || []).find(o => o.id === row.officeId);
          const hasCoords = row.checkinLat !== null && row.checkinLat !== undefined && row.checkinLat !== '';
          UI.openModal({
            size: 'lg',
            title: `Detail Absensi • ${UI.formatDate(row.attendanceDate)}`,
            subtitle: `${row.officeName} • ${row.shiftName}`,
            bodyHtml: `
              <div class="stack-md">
                <div class="row-between"><span>Status</span>${UI.statusBadge(row.status)}</div>
                <div class="row-between"><span>Check-In</span><strong>${row.checkinTime ? UI.formatTime(row.checkinTime) : '-'} (${row.checkinDistanceM ?? '-'}m)</strong></div>
                <div class="row-between"><span>Check-Out</span><strong>${row.checkoutTime ? UI.formatTime(row.checkoutTime) : '-'} (${row.checkoutDistanceM ?? '-'}m)</strong></div>
                <div class="row-between"><span>Durasi Kerja</span><strong>${UI.formatDuration(row.workDurationMinutes)}</strong></div>
                ${row.notes ? `<div class="row-between"><span>Catatan</span><span>${UI.escapeHtml(row.notes)}</span></div>` : ''}
                ${off && hasCoords ? '<div><div class="form-label" style="margin-bottom:6px;">Visualisasi Lokasi Absensi</div><div id="emp-hist-map"></div></div>' : ''}
                <div class="grid-2" style="gap:12px;">
                  <div>
                    <div class="form-label" style="margin-bottom:6px;">Foto Check-In</div>
                    ${pIn?.success ? `<img src="${pIn.data.dataUri}" style="border-radius:8px;border:1px solid var(--color-border);width:100%;" />` : '<div class="text-muted">Tidak ada foto</div>'}
                  </div>
                  <div>
                    <div class="form-label" style="margin-bottom:6px;">Foto Check-Out</div>
                    ${pOut?.success ? `<img src="${pOut.data.dataUri}" style="border-radius:8px;border:1px solid var(--color-border);width:100%;" />` : '<div class="text-muted">Tidak ada foto</div>'}
                  </div>
                </div>
              </div>
            `,
            onMount: () => {
              if (off && hasCoords) {
                MapVisualizer.render('emp-hist-map', {
                  officeName: off.name, officeLat: off.latitude, officeLng: off.longitude,
                  radiusMeters: off.radiusMeters, userLat: Number(row.checkinLat), userLng: Number(row.checkinLng), height: '190px'
                });
              }
            }
          });
        };
      });
    }

    document.getElementById('hist-apply').onclick = () => {
      filters.startDate = document.getElementById('hist-start').value;
      filters.endDate = document.getElementById('hist-end').value;
      filters.status = document.getElementById('hist-status').value;
      page = 1;
      load();
    };

    load();
  }

  /* ======================================================================
     4. MY SCHEDULE (EMPLOYEE)
     ====================================================================== */
  async function renderSchedule(outlet) {
    const res = await ApiClient.call('schedule.getMySchedule');
    if (!res.success) {
      outlet.innerHTML = UI.errorState(res.error?.message);
      return;
    }
    outlet.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <div class="card-title">Jadwal Kerja 14 Hari Ke Depan</div>
            <div class="card-subtitle">Menggabungkan jadwal khusus, shift default, dan kalender hari libur</div>
          </div>
        </div>
        ${UI.renderDataTable({
          rows: res.data.items,
          columns: [
            { label: 'Tanggal', isMobileTitle: true, render: r => `<strong>${UI.formatDate(r.date)}</strong>` },
            { label: 'Jenis', render: r => r.holidayName ? `<span class="badge badge-red">Libur: ${UI.escapeHtml(r.holidayName)}</span>` : r.isDayOff ? '<span class="badge badge-gray">Hari Libur</span>' : '<span class="badge badge-blue">Hari Kerja</span>' },
            { label: 'Shift', render: r => r.isDayOff ? '-' : UI.escapeHtml(r.shiftName) },
            { label: 'Kantor', render: r => r.isDayOff ? '-' : UI.escapeHtml(r.officeName) },
            { label: 'Catatan', render: r => UI.escapeHtml(r.notes || '-') }
          ]
        })}
      </div>
    `;
  }

  /* ======================================================================
     5. LEAVE REQUESTS (EMPLOYEE)
     ====================================================================== */
  async function renderLeaves(outlet) {
    let statusFilter = '';
    let page = 1;

    outlet.innerHTML = `
      <div class="page-toolbar">
        <div class="filter-bar">
          <select id="emp-leave-filter" class="form-control">
            <option value="">Semua Status</option>
            <option value="PENDING">Menunggu</option>
            <option value="APPROVED">Disetujui</option>
            <option value="REJECTED">Ditolak</option>
            <option value="CANCELLED">Dibatalkan</option>
          </select>
        </div>
        <button type="button" class="btn btn-primary" id="btn-new-leave">
          ${AppIcons.get('plus', 16)} Ajukan Izin / Cuti
        </button>
      </div>
      <div class="card">
        <div class="card-header">
          <div>
            <div class="card-title">Daftar Pengajuan Izin &amp; Cuti Saya</div>
            <div class="card-subtitle">Pantau status persetujuan dari Administrator HR</div>
          </div>
        </div>
        <div id="emp-leaves-slot"></div>
      </div>
    `;

    async function load() {
      const slot = document.getElementById('emp-leaves-slot');
      const res = await ApiClient.call('leave.listMy', { status: statusFilter, page, pageSize: 8 });
      if (!res.success) { slot.innerHTML = UI.errorState(res.error?.message); return; }
      slot.innerHTML = UI.renderDataTable({
        rows: res.data.items,
        pagination: res.meta.pagination,
        emptyTitle: 'Belum Ada Pengajuan Izin',
        emptyDesc: 'Klik tombol "Ajukan Izin / Cuti" untuk membuat permohonan baru.',
        columns: [
          { label: 'Jenis', isMobileTitle: true, render: r => UI.statusBadge(r.leaveType) },
          { label: 'Periode', render: r => `${UI.formatDate(r.startDate)} – ${UI.formatDate(r.endDate)} (${r.totalDays} hr)` },
          { label: 'Alasan', render: r => UI.escapeHtml(r.reason) },
          { label: 'Status', render: r => UI.statusBadge(r.status) },
          { label: 'Catatan Admin', render: r => UI.escapeHtml(r.reviewNotes || '-') },
          {
            label: 'Aksi',
            render: r => r.status === 'PENDING'
              ? `<button type="button" class="btn btn-outline btn-sm" data-cancel-leave="${r.id}">Batalkan</button>`
              : '-'
          }
        ]
      });
      UI.bindPagination(slot, (p) => { page = p; load(); });
      slot.querySelectorAll('[data-cancel-leave]').forEach(b => {
        b.onclick = async () => {
          const ok = await UI.confirm({ title: 'Batalkan Pengajuan Izin?', message: 'Pengajuan yang dibatalkan tidak akan diproses oleh Admin.', danger: true });
          if (!ok) return;
          const cr = await ApiClient.call('leave.cancel', { leaveId: b.getAttribute('data-cancel-leave') });
          if (cr.success) { UI.toast('Pengajuan izin berhasil dibatalkan.', 'info'); load(); }
          else UI.toast(cr.error?.message, 'error');
        };
      });
    }

    document.getElementById('emp-leave-filter').onchange = (e) => { statusFilter = e.target.value; page = 1; load(); };

    document.getElementById('btn-new-leave').onclick = () => {
      UI.openModal({
        title: 'Ajukan Izin / Sakit / Cuti',
        subtitle: 'Permohonan akan diteruskan ke Admin untuk tinjauan.',
        bodyHtml: `
          <form id="new-leave-form">
            <div class="form-group">
              <label class="form-label">Jenis Pengajuan <span class="form-required">*</span></label>
              <select id="lv-type" class="form-control" required>
                <option value="ANNUAL_LEAVE">Cuti Tahunan</option>
                <option value="SICK">Sakit</option>
                <option value="PERMIT">Izin Khusus</option>
                <option value="UNPAID">Izin Tanpa Upah</option>
              </select>
            </div>
            <div class="grid-form-2">
              <div class="form-group">
                <label class="form-label">Tanggal Mulai <span class="form-required">*</span></label>
                <input type="date" id="lv-start" class="form-control" required />
              </div>
              <div class="form-group">
                <label class="form-label">Tanggal Selesai <span class="form-required">*</span></label>
                <input type="date" id="lv-end" class="form-control" required />
              </div>
            </div>
            <div class="form-group">
              <label class="form-label">Alasan Lengkap <span class="form-required">*</span></label>
              <textarea id="lv-reason" class="form-control" placeholder="Jelaskan alasan pengajuan Anda..." required></textarea>
            </div>
            <div class="form-group">
              <label class="form-label">Lampiran Pendukung (Opsional, maks 2 MB)</label>
              <input type="file" id="lv-file" class="form-control" accept="image/jpeg,image/png,application/pdf" />
            </div>
          </form>
        `,
        footerHtml: `
          <button type="button" class="btn btn-outline" id="lv-cancel">Batal</button>
          <button type="button" class="btn btn-primary" id="lv-submit">Kirim Pengajuan</button>
        `,
        onMount: (root, close) => {
          root.querySelector('#lv-cancel').onclick = close;
          root.querySelector('#lv-submit').onclick = async () => {
            const file = root.querySelector('#lv-file').files[0];
            let att = null;
            try {
              if (file) att = await GeoCamera.readFileAsDataUri(file, 2 * 1024 * 1024);
            } catch (err) {
              UI.toast(err.message, 'error'); return;
            }
            const res = await ApiClient.call('leave.create', {
              idempotencyKey: ApiClient.generateIdempotencyKey(),
              leaveType: root.querySelector('#lv-type').value,
              startDate: root.querySelector('#lv-start').value,
              endDate: root.querySelector('#lv-end').value,
              reason: root.querySelector('#lv-reason').value,
              attachmentBase64: att
            });
            if (res.success) {
              UI.toast('Pengajuan izin berhasil dikirim.', 'success');
              close();
              load();
            } else {
              UI.toast(res.error?.message || 'Gagal mengirim pengajuan.', 'error');
            }
          };
        }
      });
    };

    load();
  }

  /* ======================================================================
     6. ATTENDANCE CORRECTIONS (EMPLOYEE)
     ====================================================================== */
  async function renderCorrections(outlet) {
    let statusFilter = '';
    let page = 1;

    outlet.innerHTML = `
      <div class="page-toolbar">
        <div class="filter-bar">
          <select id="emp-corr-filter" class="form-control">
            <option value="">Semua Status</option>
            <option value="PENDING">Menunggu</option>
            <option value="APPROVED">Disetujui</option>
            <option value="REJECTED">Ditolak</option>
          </select>
        </div>
        <button type="button" class="btn btn-primary" id="btn-new-corr">
          ${AppIcons.get('plus', 16)} Ajukan Koreksi Absensi
        </button>
      </div>
      <div class="card">
        <div class="card-header">
          <div>
            <div class="card-title">Riwayat Pengajuan Koreksi Absensi</div>
            <div class="card-subtitle">Gunakan jika lupa check-in/out atau terjadi kendala sinyal GPS</div>
          </div>
        </div>
        <div id="emp-corr-slot"></div>
      </div>
    `;

    async function load() {
      const slot = document.getElementById('emp-corr-slot');
      const res = await ApiClient.call('correction.listMy', { status: statusFilter, page, pageSize: 8 });
      if (!res.success) { slot.innerHTML = UI.errorState(res.error?.message); return; }
      slot.innerHTML = UI.renderDataTable({
        rows: res.data.items,
        pagination: res.meta.pagination,
        emptyTitle: 'Belum Ada Pengajuan Koreksi',
        emptyDesc: 'Anda belum pernah mengajukan koreksi kehadiran.',
        columns: [
          { label: 'Tanggal Target', isMobileTitle: true, render: r => `<strong>${UI.formatDate(r.targetDate)}</strong>` },
          { label: 'Jenis Koreksi', render: r => UI.statusBadge(r.correctionType) },
          { label: 'Jam Diajukan', render: r => `${r.requestedCheckinTime ? UI.formatTime(r.requestedCheckinTime) : '-'} s/d ${r.requestedCheckoutTime ? UI.formatTime(r.requestedCheckoutTime) : '-'}` },
          { label: 'Alasan', render: r => UI.escapeHtml(r.reason) },
          { label: 'Status', render: r => UI.statusBadge(r.status) },
          {
            label: 'Aksi',
            render: r => r.status === 'PENDING'
              ? `<button type="button" class="btn btn-outline btn-sm" data-cancel-corr="${r.id}">Batalkan</button>`
              : UI.escapeHtml(r.reviewNotes || '-')
          }
        ]
      });
      UI.bindPagination(slot, (p) => { page = p; load(); });
      slot.querySelectorAll('[data-cancel-corr]').forEach(b => {
        b.onclick = async () => {
          const ok = await UI.confirm({ title: 'Batalkan Koreksi?', message: 'Permohonan koreksi ini akan dibatalkan.', danger: true });
          if (!ok) return;
          const cr = await ApiClient.call('correction.cancel', { correctionId: b.getAttribute('data-cancel-corr') });
          if (cr.success) { UI.toast('Pengajuan koreksi dibatalkan.', 'info'); load(); }
          else UI.toast(cr.error?.message, 'error');
        };
      });
    }

    document.getElementById('emp-corr-filter').onchange = (e) => { statusFilter = e.target.value; page = 1; load(); };

    document.getElementById('btn-new-corr').onclick = () => {
      UI.openModal({
        title: 'Ajukan Koreksi Absensi',
        subtitle: 'Koreksi yang disetujui otomatis memperbarui catatan kehadiran Anda.',
        bodyHtml: `
          <form id="new-corr-form">
            <div class="grid-form-2">
              <div class="form-group">
                <label class="form-label">Tanggal Absensi <span class="form-required">*</span></label>
                <input type="date" id="cr-date" class="form-control" required />
              </div>
              <div class="form-group">
                <label class="form-label">Jenis Koreksi <span class="form-required">*</span></label>
                <select id="cr-type" class="form-control" required>
                  <option value="MISSED_CHECKIN">Lupa Check-In</option>
                  <option value="MISSED_CHECKOUT">Lupa Check-Out</option>
                  <option value="TIME_ADJUSTMENT">Penyesuaian Jam</option>
                  <option value="LOCATION_ISSUE">Kendala Lokasi GPS</option>
                </select>
              </div>
            </div>
            <div class="grid-form-2">
              <div class="form-group">
                <label class="form-label">Jam Masuk Diajukan</label>
                <input type="time" id="cr-in" class="form-control" value="08:00" />
              </div>
              <div class="form-group">
                <label class="form-label">Jam Pulang Diajukan</label>
                <input type="time" id="cr-out" class="form-control" value="17:00" />
              </div>
            </div>
            <div class="form-group">
              <label class="form-label">Alasan / Kronologi <span class="form-required">*</span></label>
              <textarea id="cr-reason" class="form-control" placeholder="Jelaskan kendala yang terjadi..." required></textarea>
            </div>
          </form>
        `,
        footerHtml: `
          <button type="button" class="btn btn-outline" id="cr-cancel">Batal</button>
          <button type="button" class="btn btn-primary" id="cr-submit">Kirim Koreksi</button>
        `,
        onMount: (root, close) => {
          root.querySelector('#cr-cancel').onclick = close;
          root.querySelector('#cr-submit').onclick = async () => {
            const dt = root.querySelector('#cr-date').value;
            const tin = root.querySelector('#cr-in').value;
            const tout = root.querySelector('#cr-out').value;
            const res = await ApiClient.call('correction.create', {
              idempotencyKey: ApiClient.generateIdempotencyKey(),
              targetDate: dt,
              correctionType: root.querySelector('#cr-type').value,
              requestedCheckinTime: dt && tin ? `${dt}T${tin}:00+07:00` : null,
              requestedCheckoutTime: dt && tout ? `${dt}T${tout}:00+07:00` : null,
              reason: root.querySelector('#cr-reason').value
            });
            if (res.success) {
              UI.toast('Pengajuan koreksi berhasil dikirim.', 'success');
              close();
              load();
            } else {
              UI.toast(res.error?.message || 'Gagal mengirim koreksi.', 'error');
            }
          };
        }
      });
    };

    load();
  }

  return {
    renderDashboard,
    renderAttendance,
    renderHistory,
    renderSchedule,
    renderLeaves,
    renderCorrections
  };
})();
