/**
 * Tampilan Admin Operasional & Persetujuan:
 * - Monitoring Kehadiran Seluruh Karyawan
 * - Tinjauan Pengajuan Izin & Cuti
 * - Tinjauan Koreksi Absensi
 */
window.ViewsAdminApprovals = (function () {

  /* ======================================================================
     1. ADMIN ATTENDANCE MONITORING
     ====================================================================== */
  async function renderAttendanceAll(outlet) {
    let search = '';
    let status = '';
    let startDate = '';
    let endDate = '';
    let page = 1;

    outlet.innerHTML = `
      <div class="page-toolbar">
        <div class="filter-bar">
          <input type="search" id="aa-search" class="form-control" placeholder="Cari nama / NIK..." />
          <input type="date" id="aa-start" class="form-control" />
          <input type="date" id="aa-end" class="form-control" />
          <select id="aa-status" class="form-control">
            <option value="">Semua Status</option>
            <option value="PRESENT">Hadir</option>
            <option value="LATE">Terlambat</option>
            <option value="CORRECTED">Dikoreksi</option>
            <option value="ON_LEAVE">Izin / Cuti</option>
          </select>
          <button type="button" class="btn btn-outline btn-sm" id="aa-apply">Filter</button>
        </div>
        <button type="button" class="btn btn-primary" id="aa-manual-btn">${AppIcons.get('plus', 16)} Input / Koreksi Manual</button>
      </div>
      <div class="card">
        <div class="card-header">
          <div>
            <div class="card-title">Data Kehadiran Seluruh Karyawan</div>
            <div class="card-subtitle">Monitor waktu check-in/out, jarak lokasi kantor, peta koordinat, dan bukti foto selfie</div>
          </div>
        </div>
        <div id="aa-table-slot"></div>
      </div>
    `;

    async function load() {
      const slot = document.getElementById('aa-table-slot');
      const res = await ApiClient.call('admin.attendance.list', { search, status, startDate, endDate, page, pageSize: 10 });
      if (!res.success) { slot.innerHTML = UI.errorState(res.error?.message); return; }

      slot.innerHTML = UI.renderDataTable({
        rows: res.data.items,
        pagination: res.meta.pagination,
        columns: [
          { label: 'Karyawan', isMobileTitle: true, render: r => `<strong>${UI.escapeHtml(r.employeeName)}</strong><div class="text-muted">${UI.escapeHtml(r.employeeCode)} • ${UI.escapeHtml(r.departmentName)}</div>` },
          { label: 'Tanggal & Kantor', render: r => `<div>${UI.formatDate(r.attendanceDate)}</div><div class="text-muted">${UI.escapeHtml(r.officeName)}</div>` },
          { label: 'Masuk', render: r => r.checkinTime ? `${UI.formatTime(r.checkinTime)} <span class="text-muted">(${r.checkinDistanceM ?? '-'}m)</span>` : '-' },
          { label: 'Pulang', render: r => r.checkoutTime ? `${UI.formatTime(r.checkoutTime)} <span class="text-muted">(${r.checkoutDistanceM ?? '-'}m)</span>` : '-' },
          { label: 'Status', render: r => `${UI.statusBadge(r.status)} ${r.lateMinutes > 0 ? `<div class="text-muted">+${r.lateMinutes}m</div>` : ''}` },
          {
            label: 'Verifikasi',
            render: r => `<button type="button" class="btn btn-outline btn-sm" data-aa-detail="${r.id}">${AppIcons.get('eye', 14)} Detail &amp; Foto</button>`
          }
        ]
      });

      UI.bindPagination(slot, (p) => { page = p; load(); });
      slot.querySelectorAll('[data-aa-detail]').forEach(b => {
        b.onclick = async () => {
          const row = res.data.items.find(x => x.id === b.getAttribute('data-aa-detail'));
          if (!row) return;
          const [pIn, pOut, offRes] = await Promise.all([
            row.checkinPhotoFileId ? ApiClient.call('files.getPreview', { fileId: row.checkinPhotoFileId }) : Promise.resolve(null),
            row.checkoutPhotoFileId ? ApiClient.call('files.getPreview', { fileId: row.checkoutPhotoFileId }) : Promise.resolve(null),
            ApiClient.call('admin.offices.list')
          ]);
          const off = (offRes?.data?.items || []).find(o => o.id === row.officeId);

          UI.openModal({
            size: 'lg',
            title: `Verifikasi Kehadiran • ${row.employeeName}`,
            subtitle: `${row.employeeCode} • ${UI.formatDate(row.attendanceDate)} • ${row.officeName}`,
            bodyHtml: `
              <div class="stack-md">
                <div class="row-between"><span>Status</span>${UI.statusBadge(row.status)}</div>
                <div class="row-between"><span>Check-In</span><strong>${row.checkinTime ? UI.formatTime(row.checkinTime) : '-'} (Jarak: ${row.checkinDistanceM ?? '-'}m, Akurasi: ±${row.checkinAccuracyM ?? '-'}m)</strong></div>
                <div class="row-between"><span>Check-Out</span><strong>${row.checkoutTime ? UI.formatTime(row.checkoutTime) : '-'} (Jarak: ${row.checkoutDistanceM ?? '-'}m)</strong></div>
                ${row.anomalyFlags ? `<div class="badge badge-amber">Catatan Anomali: ${UI.escapeHtml(row.anomalyFlags)}</div>` : ''}
                ${off ? '<div><div class="form-label" style="margin-bottom:6px;">Visualisasi Lokasi Absensi</div><div id="aa-detail-map"></div></div>' : ''}
                <div class="grid-2" style="gap:12px;">
                  <div>
                    <div class="form-label" style="margin-bottom:6px;">Selfie Check-In</div>
                    ${pIn?.success ? `<img src="${pIn.data.dataUri}" style="border-radius:8px;border:1px solid var(--color-border);width:100%;" />` : '<div class="text-muted">Tidak ada foto</div>'}
                  </div>
                  <div>
                    <div class="form-label" style="margin-bottom:6px;">Selfie Check-Out</div>
                    ${pOut?.success ? `<img src="${pOut.data.dataUri}" style="border-radius:8px;border:1px solid var(--color-border);width:100%;" />` : '<div class="text-muted">Tidak ada foto</div>'}
                  </div>
                </div>
              </div>
            `,
            onMount: () => {
              if (off) {
                MapVisualizer.render('aa-detail-map', {
                  officeName: off.name,
                  officeLat: off.latitude,
                  officeLng: off.longitude,
                  radiusMeters: off.radiusMeters,
                  userLat: row.checkinLat,
                  userLng: row.checkinLng,
                  height: '200px'
                });
              }
            }
          });
        };
      });
    }

    document.getElementById('aa-manual-btn').onclick = async () => {
      const empRes = await ApiClient.call('admin.employees.list', { pageSize: 100 });
      const emps = empRes.success ? empRes.data.items : [];
      const today = new Date().toISOString().slice(0, 10);
      UI.openModal({
        title: 'Input / Koreksi Kehadiran Manual (Admin)',
        subtitle: 'Tercatat permanen pada Audit Log dengan catatan alasan.',
        bodyHtml: `
          <div class="form-group">
            <label class="form-label">Karyawan <span class="form-required">*</span></label>
            <select id="man-emp" class="form-control">
              ${emps.map(e => `<option value="${e.id}">${UI.escapeHtml(e.fullName)} (${UI.escapeHtml(e.employeeCode)})</option>`).join('')}
            </select>
          </div>
          <div class="grid-form-2">
            <div class="form-group"><label class="form-label">Tanggal <span class="form-required">*</span></label><input type="date" id="man-date" class="form-control" value="${today}" /></div>
            <div class="form-group"><label class="form-label">Status Kehadiran</label><select id="man-status" class="form-control"><option value="PRESENT">Hadir (PRESENT)</option><option value="LATE">Terlambat (LATE)</option><option value="CORRECTED">Dikoreksi (CORRECTED)</option><option value="ON_LEAVE">Izin/Cuti (ON_LEAVE)</option><option value="ABSENT">Tidak Hadir (ABSENT)</option></select></div>
            <div class="form-group"><label class="form-label">Jam Masuk</label><input type="time" id="man-in" class="form-control" value="08:00" /></div>
            <div class="form-group"><label class="form-label">Jam Pulang</label><input type="time" id="man-out" class="form-control" value="17:00" /></div>
          </div>
          <div class="form-group"><label class="form-label">Catatan Alasan Admin <span class="form-required">*</span></label><textarea id="man-notes" class="form-control" placeholder="Alasan input/koreksi manual..." required></textarea></div>
        `,
        footerHtml: `<button type="button" class="btn btn-outline" id="man-cancel">Batal</button><button type="button" class="btn btn-primary" id="man-save">Simpan Absensi</button>`,
        onMount: (root, close) => {
          root.querySelector('#man-cancel').onclick = close;
          root.querySelector('#man-save').onclick = async () => {
            const dt = root.querySelector('#man-date').value;
            const tin = root.querySelector('#man-in').value;
            const tout = root.querySelector('#man-out').value;
            const r = await ApiClient.call('admin.attendance.upsertManual', {
              employeeId: root.querySelector('#man-emp').value,
              attendanceDate: dt,
              status: root.querySelector('#man-status').value,
              checkinTime: dt && tin ? `${dt}T${tin}:00+07:00` : '',
              checkoutTime: dt && tout ? `${dt}T${tout}:00+07:00` : '',
              notes: root.querySelector('#man-notes').value
            });
            if (r.success) { UI.toast('Data kehadiran manual berhasil disimpan.', 'success'); close(); load(); }
            else UI.toast(r.error?.message, 'error');
          };
        }
      });
    };

    document.getElementById('aa-apply').onclick = () => {
      search = document.getElementById('aa-search').value;
      startDate = document.getElementById('aa-start').value;
      endDate = document.getElementById('aa-end').value;
      status = document.getElementById('aa-status').value;
      page = 1;
      load();
    };
    load();
  }

  /* ======================================================================
     2. ADMIN LEAVE REQUESTS APPROVAL
     ====================================================================== */
  async function renderLeavesAdmin(outlet) {
    let statusFilter = '';
    let page = 1;

    outlet.innerHTML = `
      <div class="page-toolbar">
        <div class="tabs">
          <button type="button" class="tab-btn active" data-lf="">Semua</button>
          <button type="button" class="tab-btn" data-lf="PENDING">Menunggu Tinjauan</button>
          <button type="button" class="tab-btn" data-lf="APPROVED">Disetujui</button>
          <button type="button" class="tab-btn" data-lf="REJECTED">Ditolak</button>
        </div>
      </div>
      <div class="card">
        <div class="card-header"><div><div class="card-title">Persetujuan Izin &amp; Cuti Karyawan</div><div class="card-subtitle">Keputusan persetujuan otomatis tercatat di Audit Log</div></div></div>
        <div id="adm-leaves-slot"></div>
      </div>
    `;

    async function load() {
      const slot = document.getElementById('adm-leaves-slot');
      const res = await ApiClient.call('admin.leave.listAll', { status: statusFilter, page, pageSize: 10 });
      if (!res.success) { slot.innerHTML = UI.errorState(res.error?.message); return; }

      slot.innerHTML = UI.renderDataTable({
        rows: res.data.items,
        pagination: res.meta.pagination,
        columns: [
          { label: 'Karyawan', isMobileTitle: true, render: r => `<strong>${UI.escapeHtml(r.employeeName)}</strong><div class="text-muted">${UI.escapeHtml(r.employeeCode)} • ${UI.escapeHtml(r.departmentName)}</div>` },
          { label: 'Jenis', render: r => UI.statusBadge(r.leaveType) },
          { label: 'Periode', render: r => `${UI.formatDate(r.startDate)} – ${UI.formatDate(r.endDate)} (${r.totalDays} hr)` },
          { label: 'Alasan', render: r => UI.escapeHtml(r.reason) },
          { label: 'Status', render: r => UI.statusBadge(r.status) },
          {
            label: 'Aksi',
            render: r => r.status === 'PENDING'
              ? `<div class="row-gap">
                   <button type="button" class="btn btn-success btn-sm" data-lv-dec="APPROVED" data-lv-id="${r.id}">Setujui</button>
                   <button type="button" class="btn btn-danger btn-sm" data-lv-dec="REJECTED" data-lv-id="${r.id}">Tolak</button>
                 </div>`
              : `<span class="text-muted">${UI.escapeHtml(r.reviewNotes || 'Selesai')}</span>`
          }
        ]
      });

      UI.bindPagination(slot, (p) => { page = p; load(); });
      slot.querySelectorAll('[data-lv-dec]').forEach(b => {
        b.onclick = () => {
          const id = b.getAttribute('data-lv-id');
          const decision = b.getAttribute('data-lv-dec');
          const item = res.data.items.find(x => x.id === id);
          UI.openModal({
            size: 'sm',
            title: decision === 'APPROVED' ? 'Setujui Pengajuan Izin' : 'Tolak Pengajuan Izin',
            subtitle: `${item.employeeName} • ${item.totalDays} hari`,
            bodyHtml: `
              <div class="form-group">
                <label class="form-label">Catatan Peninjau</label>
                <textarea id="rlv-notes" class="form-control" placeholder="Tambahkan catatan (opsional)..."></textarea>
              </div>
            `,
            footerHtml: `
              <button type="button" class="btn btn-outline" id="rlv-cancel">Batal</button>
              <button type="button" class="btn ${decision === 'APPROVED' ? 'btn-success' : 'btn-danger'}" id="rlv-confirm">${decision === 'APPROVED' ? 'Ya, Setujui' : 'Ya, Tolak'}</button>
            `,
            onMount: (root, close) => {
              root.querySelector('#rlv-cancel').onclick = close;
              root.querySelector('#rlv-confirm').onclick = async () => {
                const r = await ApiClient.call('admin.leave.review', {
                  leaveId: id,
                  decision,
                  reviewNotes: root.querySelector('#rlv-notes').value
                });
                if (r.success) {
                  UI.toast(decision === 'APPROVED' ? 'Pengajuan izin disetujui.' : 'Pengajuan izin ditolak.', decision === 'APPROVED' ? 'success' : 'info');
                  close();
                  load();
                  AppRouter.refreshAdminBadges();
                } else UI.toast(r.error?.message, 'error');
              };
            }
          });
        };
      });
    }

    outlet.querySelectorAll('[data-lf]').forEach(t => {
      t.onclick = () => {
        outlet.querySelectorAll('[data-lf]').forEach(x => x.classList.remove('active'));
        t.classList.add('active');
        statusFilter = t.getAttribute('data-lf');
        page = 1;
        load();
      };
    });
    load();
  }

  /* ======================================================================
     3. ADMIN ATTENDANCE CORRECTIONS APPROVAL
     ====================================================================== */
  async function renderCorrectionsAdmin(outlet) {
    let statusFilter = '';
    let page = 1;

    outlet.innerHTML = `
      <div class="page-toolbar">
        <div class="tabs">
          <button type="button" class="tab-btn active" data-cf="">Semua</button>
          <button type="button" class="tab-btn" data-cf="PENDING">Menunggu Tinjauan</button>
          <button type="button" class="tab-btn" data-cf="APPROVED">Disetujui</button>
          <button type="button" class="tab-btn" data-cf="REJECTED">Ditolak</button>
        </div>
      </div>
      <div class="card">
        <div class="card-header"><div><div class="card-title">Persetujuan Koreksi Absensi</div><div class="card-subtitle">Koreksi yang disetujui otomatis memperbarui data kehadiran terkait</div></div></div>
        <div id="adm-corr-slot"></div>
      </div>
    `;

    async function load() {
      const slot = document.getElementById('adm-corr-slot');
      const res = await ApiClient.call('admin.correction.listAll', { status: statusFilter, page, pageSize: 10 });
      if (!res.success) { slot.innerHTML = UI.errorState(res.error?.message); return; }

      slot.innerHTML = UI.renderDataTable({
        rows: res.data.items,
        pagination: res.meta.pagination,
        columns: [
          { label: 'Karyawan', isMobileTitle: true, render: r => `<strong>${UI.escapeHtml(r.employeeName)}</strong><div class="text-muted">${UI.escapeHtml(r.employeeCode)}</div>` },
          { label: 'Tanggal Target', render: r => UI.formatDate(r.targetDate) },
          { label: 'Jenis', render: r => UI.statusBadge(r.correctionType) },
          { label: 'Jam Diajukan', render: r => `${r.requestedCheckinTime ? UI.formatTime(r.requestedCheckinTime) : '-'} – ${r.requestedCheckoutTime ? UI.formatTime(r.requestedCheckoutTime) : '-'}` },
          { label: 'Alasan', render: r => UI.escapeHtml(r.reason) },
          { label: 'Status', render: r => UI.statusBadge(r.status) },
          {
            label: 'Aksi',
            render: r => r.status === 'PENDING'
              ? `<div class="row-gap">
                   <button type="button" class="btn btn-success btn-sm" data-cr-dec="APPROVED" data-cr-id="${r.id}">Setujui</button>
                   <button type="button" class="btn btn-danger btn-sm" data-cr-dec="REJECTED" data-cr-id="${r.id}">Tolak</button>
                 </div>`
              : `<span class="text-muted">${UI.escapeHtml(r.reviewNotes || 'Selesai')}</span>`
          }
        ]
      });

      UI.bindPagination(slot, (p) => { page = p; load(); });
      slot.querySelectorAll('[data-cr-dec]').forEach(b => {
        b.onclick = () => {
          const id = b.getAttribute('data-cr-id');
          const decision = b.getAttribute('data-cr-dec');
          const item = res.data.items.find(x => x.id === id);
          UI.openModal({
            size: 'sm',
            title: decision === 'APPROVED' ? 'Setujui Koreksi Absensi' : 'Tolak Koreksi Absensi',
            subtitle: `${item.employeeName} • ${UI.formatDate(item.targetDate)}`,
            bodyHtml: `
              <div class="form-group">
                <label class="form-label">Catatan Peninjau</label>
                <textarea id="rcr-notes" class="form-control" placeholder="Tambahkan catatan (opsional)..."></textarea>
              </div>
            `,
            footerHtml: `
              <button type="button" class="btn btn-outline" id="rcr-cancel">Batal</button>
              <button type="button" class="btn ${decision === 'APPROVED' ? 'btn-success' : 'btn-danger'}" id="rcr-confirm">${decision === 'APPROVED' ? 'Setujui &amp; Perbarui Absensi' : 'Tolak'}</button>
            `,
            onMount: (root, close) => {
              root.querySelector('#rcr-cancel').onclick = close;
              root.querySelector('#rcr-confirm').onclick = async () => {
                const r = await ApiClient.call('admin.correction.review', {
                  correctionId: id,
                  decision,
                  reviewNotes: root.querySelector('#rcr-notes').value
                });
                if (r.success) {
                  UI.toast(decision === 'APPROVED' ? 'Koreksi disetujui dan absensi diperbarui.' : 'Koreksi absensi ditolak.', decision === 'APPROVED' ? 'success' : 'info');
                  close();
                  load();
                  AppRouter.refreshAdminBadges();
                } else UI.toast(r.error?.message, 'error');
              };
            }
          });
        };
      });
    }

    outlet.querySelectorAll('[data-cf]').forEach(t => {
      t.onclick = () => {
        outlet.querySelectorAll('[data-cf]').forEach(x => x.classList.remove('active'));
        t.classList.add('active');
        statusFilter = t.getAttribute('data-cf');
        page = 1;
        load();
      };
    });
    load();
  }

  return { renderAttendanceAll, renderLeavesAdmin, renderCorrectionsAdmin };
})();
