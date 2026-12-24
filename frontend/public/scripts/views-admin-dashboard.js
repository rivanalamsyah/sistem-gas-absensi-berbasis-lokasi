/**
 * Tampilan Admin: Dashboard, Reports, Audit Logs, System Settings
 */
window.ViewsAdminDashboard = (function () {

  function buildTrendChartSvg(trend) {
    if (!trend || !trend.length) return '';
    const w = 640;
    const h = 220;
    const padL = 36;
    const padR = 16;
    const padT = 18;
    const padB = 34;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const maxVal = Math.max(5, ...trend.map(t => (t.present || 0) + (t.late || 0) + (t.absent || 0)));
    const slotW = plotW / trend.length;
    const barW = Math.min(28, slotW * 0.56);

    const gridLines = [0, 0.25, 0.5, 0.75, 1].map(ratio => {
      const y = padT + plotH * (1 - ratio);
      const val = Math.round(maxVal * ratio);
      return `
        <line x1="${padL}" y1="${y}" x2="${w - padR}" y2="${y}" stroke="#E2E8F0" stroke-dasharray="3 3" />
        <text x="${padL - 8}" y="${y + 4}" text-anchor="end" font-size="10.5" fill="#64748B">${val}</text>
      `;
    }).join('');

    const bars = trend.map((t, idx) => {
      const cx = padL + idx * slotW + slotW / 2;
      const x = cx - barW / 2;
      const hPresent = (t.present / maxVal) * plotH;
      const hLate = (t.late / maxVal) * plotH;
      const hAbsent = (t.absent / maxVal) * plotH;

      const yPresent = padT + plotH - hPresent;
      const yLate = yPresent - hLate;
      const yAbsent = yLate - hAbsent;

      return `
        <g>
          <title>${t.date}: Hadir ${t.present}, Terlambat ${t.late}, Tidak Hadir/Izin ${t.absent}</title>
          <rect x="${x}" y="${yAbsent}" width="${barW}" height="${Math.max(0, hAbsent)}" rx="3" fill="#CBD5E1" />
          <rect x="${x}" y="${yLate}" width="${barW}" height="${Math.max(0, hLate)}" fill="#F59E0B" />
          <rect x="${x}" y="${yPresent}" width="${barW}" height="${Math.max(0, hPresent)}" rx="2" fill="#1D4ED8" />
          <text x="${cx}" y="${h - 10}" text-anchor="middle" font-size="10.5" fill="#64748B">${UI.escapeHtml(t.label)}</text>
        </g>
      `;
    }).join('');

    return `
      <svg viewBox="0 0 ${w} ${h}" style="width:100%;height:auto;display:block;" role="img" aria-label="Grafik tren kehadiran">
        ${gridLines}
        ${bars}
      </svg>
    `;
  }

  /* ======================================================================
     1. ADMIN DASHBOARD
     ====================================================================== */
  async function renderDashboard(outlet) {
    let trendDays = 7;

    async function load() {
      const res = await ApiClient.call('admin.dashboard.summary', { days: trendDays });
      if (!res.success) {
        outlet.innerHTML = UI.errorState(res.error?.message, 'retry-adm-dash');
        document.getElementById('retry-adm-dash')?.addEventListener('click', load);
        return;
      }
      const { kpis, trend, recentActivities } = res.data;
      const attendancePct = kpis.totalEmployees ? Math.round((kpis.presentToday / kpis.totalEmployees) * 100) : 0;

      outlet.innerHTML = `
        <div class="grid-kpi mb-16">
          <div class="kpi-card">
            <div class="kpi-top"><span class="kpi-label">Total Karyawan Aktif</span><div class="kpi-icon blue">${AppIcons.get('users', 18)}</div></div>
            <div class="kpi-value">${kpis.totalEmployees}</div>
            <div class="kpi-meta">Terdaftar &amp; siap absensi</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-top"><span class="kpi-label">Kehadiran Hari Ini</span><div class="kpi-icon green">${AppIcons.get('checkCircle', 18)}</div></div>
            <div class="kpi-value">${kpis.presentToday} <span style="font-size:14px;font-weight:600;color:var(--color-success);">(${attendancePct}%)</span></div>
            <div class="kpi-meta">${kpis.onTimeToday} tepat waktu</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-top"><span class="kpi-label">Keterlambatan</span><div class="kpi-icon amber">${AppIcons.get('clock', 18)}</div></div>
            <div class="kpi-value">${kpis.lateToday}</div>
            <div class="kpi-meta">Melewati toleransi shift</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-top"><span class="kpi-label">Tidak Hadir / Belum Absen</span><div class="kpi-icon red">${AppIcons.get('alertTriangle', 18)}</div></div>
            <div class="kpi-value">${kpis.absentOrNotCheckedIn}</div>
            <div class="kpi-meta">${kpis.onLeaveToday} izin/cuti disetujui hari ini</div>
          </div>
        </div>

        <div class="grid-dashboard-admin">
          <div class="card">
            <div class="card-header">
              <div>
                <div class="card-title">Grafik Tren Kehadiran</div>
                <div class="card-subtitle">Distribusi kehadiran tepat waktu, terlambat, dan tidak hadir</div>
              </div>
              <div class="tabs">
                <button type="button" class="tab-btn ${trendDays === 7 ? 'active' : ''}" data-tdays="7">7 Hari</button>
                <button type="button" class="tab-btn ${trendDays === 14 ? 'active' : ''}" data-tdays="14">14 Hari</button>
              </div>
            </div>
            <div class="card-body">
              <div class="chart-wrap">${buildTrendChartSvg(trend)}</div>
              <div class="chart-legend">
                <span><span class="legend-dot" style="background:#1D4ED8;"></span>Hadir Tepat Waktu</span>
                <span><span class="legend-dot" style="background:#F59E0B;"></span>Terlambat</span>
                <span><span class="legend-dot" style="background:#CBD5E1;"></span>Tidak Hadir / Izin</span>
              </div>
            </div>
          </div>

          <div class="card">
            <div class="card-header">
              <div>
                <div class="card-title">Antrean Persetujuan</div>
                <div class="card-subtitle">Permohonan menunggu tinjauan Anda</div>
              </div>
            </div>
            <div class="card-body stack-md">
              <div style="padding:14px;border-radius:var(--radius-md);background:var(--color-soft-blue);border:1px solid var(--color-blue-border);" class="row-between">
                <div>
                  <div style="font-weight:700;color:var(--color-navy);">Pengajuan Izin &amp; Cuti</div>
                  <div class="text-muted">${kpis.pendingLeaves} permohonan menunggu keputusan</div>
                </div>
                <button type="button" class="btn btn-primary btn-sm" id="adm-go-leaves">Tinjau</button>
              </div>

              <div style="padding:14px;border-radius:var(--radius-md);background:var(--color-bg);border:1px solid var(--color-border);" class="row-between">
                <div>
                  <div style="font-weight:700;color:var(--color-navy);">Koreksi Absensi</div>
                  <div class="text-muted">${kpis.pendingCorrections} permohonan menunggu keputusan</div>
                </div>
                <button type="button" class="btn btn-outline btn-sm" id="adm-go-corr">Tinjau</button>
              </div>

              <div style="border-top:1px solid var(--color-border);padding-top:12px;">
                <div class="form-label" style="margin-bottom:8px;">Pintasan Cepat</div>
                <div class="row-gap">
                  <button type="button" class="btn btn-outline btn-sm" id="adm-quick-emp">+ Karyawan</button>
                  <button type="button" class="btn btn-outline btn-sm" id="adm-quick-rep">Ekspor Laporan</button>
                  <button type="button" class="btn btn-outline btn-sm" id="adm-quick-off">Atur Geofence</button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="card mt-16">
          <div class="card-header">
            <div>
              <div class="card-title">Aktivitas Kehadiran Terbaru</div>
              <div class="card-subtitle">Check-in &amp; check-out terkini beserta jarak GPS</div>
            </div>
            <button type="button" class="btn btn-outline btn-sm" id="adm-view-all-att">Lihat Semua</button>
          </div>
          ${UI.renderDataTable({
            rows: recentActivities,
            columns: [
              { label: 'Karyawan', isMobileTitle: true, render: r => `<strong>${UI.escapeHtml(r.employeeName)}</strong><div class="text-muted">${UI.escapeHtml(r.employeeCode)}</div>` },
              { label: 'Kantor', render: r => UI.escapeHtml(r.officeName) },
              { label: 'Tanggal & Jam', render: r => `${UI.formatDate(r.attendanceDate)} • <strong>${UI.formatTime(r.checkinTime)}</strong>` },
              { label: 'Jarak GPS', render: r => r.distanceM !== null && r.distanceM !== undefined ? `${r.distanceM} m` : '-' },
              { label: 'Status', render: r => UI.statusBadge(r.status) },
              { label: 'Selfie', render: r => r.checkinPhotoFileId ? `<button type="button" class="btn btn-outline btn-sm" data-view-photo="${r.checkinPhotoFileId}" data-pname="${UI.escapeHtml(r.employeeName)}">${AppIcons.get('eye', 14)} Foto</button>` : '-' }
            ]
          })}
        </div>
      `;

      outlet.querySelectorAll('[data-tdays]').forEach(b => {
        b.onclick = () => { trendDays = Number(b.getAttribute('data-tdays')); load(); };
      });
      document.getElementById('adm-go-leaves').onclick = () => AppRouter.navigate('leaves');
      document.getElementById('adm-go-corr').onclick = () => AppRouter.navigate('corrections');
      document.getElementById('adm-quick-emp').onclick = () => AppRouter.navigate('employees');
      document.getElementById('adm-quick-rep').onclick = () => AppRouter.navigate('reports');
      document.getElementById('adm-quick-off').onclick = () => AppRouter.navigate('offices');
      document.getElementById('adm-view-all-att').onclick = () => AppRouter.navigate('admin-attendance');

      outlet.querySelectorAll('[data-view-photo]').forEach(b => {
        b.onclick = async () => {
          const pRes = await ApiClient.call('files.getPreview', { fileId: b.getAttribute('data-view-photo') });
          if (pRes.success) {
            UI.openModal({
              size: 'sm',
              title: `Verifikasi Selfie • ${b.getAttribute('data-pname')}`,
              bodyHtml: `<img src="${pRes.data.dataUri}" alt="Foto Selfie" style="width:100%;border-radius:10px;border:1px solid var(--color-border);" />`
            });
          }
        };
      });
    }

    load();
  }

  /* ======================================================================
     2. REPORTS & ANALYTICS PAGE (DAILY / WEEKLY / MONTHLY + CSV & PDF)
     ====================================================================== */
  async function renderReports(outlet) {
    const now = new Date();
    let periodType = 'MONTHLY';
    let month = String(now.getMonth() + 1).padStart(2, '0');
    let year = String(now.getFullYear());
    let startDate = new Date().toISOString().slice(0, 10);
    let endDate = startDate;
    let deptId = '';
    let officeId = '';
    let status = '';
    let search = '';

    const [deptRes, offRes] = await Promise.all([
      ApiClient.call('admin.departments.list'),
      ApiClient.call('admin.offices.list')
    ]);
    const departments = deptRes.success ? deptRes.data.items : [];
    const offices = offRes.success ? offRes.data.items : [];

    outlet.innerHTML = `
      <div class="card mb-16">
        <div class="card-body stack-md">
          <div class="row-between">
            <div class="tabs">
              <button type="button" class="tab-btn active" data-pt="MONTHLY">Bulanan</button>
              <button type="button" class="tab-btn" data-pt="WEEKLY">Mingguan</button>
              <button type="button" class="tab-btn" data-pt="DAILY">Harian</button>
              <button type="button" class="tab-btn" data-pt="CUSTOM">Rentang Kustom</button>
            </div>
            <div class="row-gap">
              <button type="button" class="btn btn-outline" id="rep-pdf-btn">${AppIcons.get('fileText', 16)} Ekspor PDF</button>
              <button type="button" class="btn btn-primary" id="rep-csv-btn">${AppIcons.get('download', 16)} Ekspor Excel (CSV)</button>
            </div>
          </div>
          <div class="filter-bar">
            <input type="search" id="rep-search" class="form-control" placeholder="Nama atau NIK karyawan..." />
            <select id="rep-month" class="form-control">
              ${['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'].map((n, i) => {
                const v = String(i + 1).padStart(2, '0');
                return `<option value="${v}" ${v === month ? 'selected' : ''}>${n}</option>`;
              }).join('')}
            </select>
            <select id="rep-year" class="form-control">
              <option value="${year}" selected>${year}</option>
              <option value="${Number(year) - 1}">${Number(year) - 1}</option>
            </select>
            <input type="date" id="rep-start" class="form-control app-hidden" value="${startDate}" />
            <input type="date" id="rep-end" class="form-control app-hidden" value="${endDate}" />
            <select id="rep-dept" class="form-control">
              <option value="">Semua Departemen</option>
              ${departments.map(d => `<option value="${d.id}">${UI.escapeHtml(d.name)}</option>`).join('')}
            </select>
            <select id="rep-office" class="form-control">
              <option value="">Semua Kantor</option>
              ${offices.map(o => `<option value="${o.id}">${UI.escapeHtml(o.name)}</option>`).join('')}
            </select>
            <select id="rep-status" class="form-control">
              <option value="">Semua Status</option>
              <option value="PRESENT">Hadir</option>
              <option value="LATE">Terlambat</option>
              <option value="ON_LEAVE">Izin / Sakit / Cuti</option>
              <option value="ABSENT">Alpha</option>
            </select>
            <button type="button" class="btn btn-primary btn-sm" id="rep-filter-btn">Terapkan Filter</button>
          </div>
        </div>
      </div>

      <div class="grid-kpi mb-16" id="rep-analytics-slot"></div>

      <div class="card">
        <div class="card-header">
          <div>
            <div class="card-title">Rekapitulasi Kehadiran Karyawan</div>
            <div class="card-subtitle" id="rep-subtitle">Memuat data...</div>
          </div>
        </div>
        <div id="rep-table-slot"></div>
      </div>
    `;

    function getFilterPayload() {
      return { periodType, month, year, startDate, endDate, date: startDate, departmentId: deptId, officeId, status, search };
    }

    function syncPeriodInputs() {
      const isMonth = periodType === 'MONTHLY';
      document.getElementById('rep-month').classList.toggle('app-hidden', !isMonth);
      document.getElementById('rep-year').classList.toggle('app-hidden', !isMonth);
      document.getElementById('rep-start').classList.toggle('app-hidden', isMonth);
      document.getElementById('rep-end').classList.toggle('app-hidden', isMonth || periodType === 'DAILY');
    }

    async function load() {
      const slot = document.getElementById('rep-table-slot');
      const res = await ApiClient.call('admin.reports.monthlySummary', getFilterPayload());
      if (!res.success) { slot.innerHTML = UI.errorState(res.error?.message); return; }
      const { items, bounds, analytics } = res.data;
      document.getElementById('rep-subtitle').textContent = `Periode: ${bounds.label} (${items.length} karyawan)`;

      document.getElementById('rep-analytics-slot').innerHTML = `
        <div class="kpi-card"><div class="kpi-label">Total Kehadiran</div><div class="kpi-value">${analytics.totalPresent}</div><div class="kpi-meta">${analytics.totalEmployees} karyawan terfilter</div></div>
        <div class="kpi-card"><div class="kpi-label">Total Terlambat</div><div class="kpi-value" style="color:var(--color-warning);">${analytics.totalLate}</div><div class="kpi-meta">Kejadian melewati toleransi</div></div>
        <div class="kpi-card"><div class="kpi-label">Izin / Sakit / Cuti</div><div class="kpi-value" style="color:var(--color-primary);">${analytics.totalPermit + analytics.totalSick + analytics.totalAnnualLeave}</div><div class="kpi-meta">Izin ${analytics.totalPermit} • Sakit ${analytics.totalSick} • Cuti ${analytics.totalAnnualLeave}</div></div>
        <div class="kpi-card"><div class="kpi-label">Total Jam Kerja</div><div class="kpi-value">${(analytics.totalWorkMinutes / 60).toFixed(1)}j</div><div class="kpi-meta">Alpha tercatat: ${analytics.totalAbsent} hari</div></div>
      `;

      slot.innerHTML = UI.renderDataTable({
        rows: items,
        columns: [
          { label: 'Karyawan', isMobileTitle: true, render: r => `<strong>${UI.escapeHtml(r.fullName)}</strong><div class="text-muted">${UI.escapeHtml(r.employeeCode)} • ${UI.escapeHtml(r.departmentName)}</div>` },
          { label: 'Kantor', render: r => UI.escapeHtml(r.officeName) },
          { label: 'Kerja', render: r => `${r.workDays} hr` },
          { label: 'Hadir', render: r => `<strong>${r.presentDays}</strong> (${r.onTimeDays} tepat)` },
          { label: 'Terlambat', render: r => r.lateDays > 0 ? `<span class="badge badge-amber">${r.lateDays}x (${r.lateMinutes}m)</span>` : '0' },
          { label: 'Izin/Sakit/Cuti', render: r => `${r.permitDays}/${r.sickDays}/${r.annualLeaveDays}` },
          { label: 'Alpha', render: r => r.absentDays > 0 ? `<span class="badge badge-red">${r.absentDays} hr</span>` : '0' },
          { label: 'Jam Kerja', render: r => `<strong>${r.totalWorkHours} jam</strong>` }
        ]
      });
    }

    outlet.querySelectorAll('[data-pt]').forEach(btn => {
      btn.onclick = () => {
        outlet.querySelectorAll('[data-pt]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        periodType = btn.getAttribute('data-pt');
        syncPeriodInputs();
        load();
      };
    });

    document.getElementById('rep-filter-btn').onclick = () => {
      search = document.getElementById('rep-search').value;
      month = document.getElementById('rep-month').value;
      year = document.getElementById('rep-year').value;
      startDate = document.getElementById('rep-start').value;
      endDate = document.getElementById('rep-end').value;
      deptId = document.getElementById('rep-dept').value;
      officeId = document.getElementById('rep-office').value;
      status = document.getElementById('rep-status').value;
      load();
    };

    document.getElementById('rep-csv-btn').onclick = async () => {
      const res = await ApiClient.call('admin.reports.exportCsv', getFilterPayload());
      if (!res.success) { UI.toast(res.error?.message || 'Gagal mengekspor CSV.', 'error'); return; }
      const blob = new Blob([res.data.csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = res.data.fileName;
      a.click();
      URL.revokeObjectURL(url);
      UI.toast('Laporan CSV (kompatibel Excel) berhasil diunduh.', 'success');
    };

    document.getElementById('rep-pdf-btn').onclick = async () => {
      const btn = document.getElementById('rep-pdf-btn');
      btn.disabled = true;
      btn.textContent = 'Membuat PDF...';
      try {
        const res = await ApiClient.call('admin.reports.exportPdf', getFilterPayload());
        if (!res.success) { UI.toast(res.error?.message || 'Gagal membuat PDF.', 'error'); return; }
        const link = document.createElement('a');
        link.href = `data:${res.data.mimeType};base64,${res.data.base64}`;
        link.download = res.data.fileName;
        link.click();
        UI.toast('Laporan PDF berhasil dibuat dan diunduh.', 'success');
      } finally {
        btn.disabled = false;
        btn.innerHTML = `${AppIcons.get('fileText', 16)} Ekspor PDF`;
      }
    };

    load();
  }

  /* ======================================================================
     3. AUDIT LOGS (ADMIN)
     ====================================================================== */
  async function renderAuditLogs(outlet) {
    let search = '';
    let status = '';
    let page = 1;

    outlet.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <div class="card-title">Log Audit Keamanan &amp; Aktivitas</div>
            <div class="card-subtitle">Catatan append-only seluruh aksi login, mutasi data, dan penolakan akses</div>
          </div>
          <div class="filter-bar">
            <input type="search" id="audit-search" class="form-control" placeholder="Cari aksi / akun / entitas..." />
            <select id="audit-status" class="form-control">
              <option value="">Semua Hasil</option>
              <option value="SUCCESS">Berhasil</option>
              <option value="FAILURE">Gagal</option>
              <option value="DENIED">Ditolak Akses</option>
            </select>
            <button type="button" class="btn btn-primary btn-sm" id="audit-apply">Filter</button>
          </div>
        </div>
        <div id="audit-table-slot"></div>
      </div>
    `;

    async function load() {
      const slot = document.getElementById('audit-table-slot');
      const res = await ApiClient.call('admin.audit.list', { search, status, page, pageSize: 12 });
      if (!res.success) { slot.innerHTML = UI.errorState(res.error?.message); return; }
      slot.innerHTML = UI.renderDataTable({
        rows: res.data.items,
        pagination: res.meta.pagination,
        columns: [
          { label: 'Waktu', isMobileTitle: true, render: r => UI.formatDateTime(r.timestamp) },
          { label: 'Pelaku', render: r => `<div>${UI.escapeHtml(r.actorUsername)}</div><div class="text-muted">${UI.escapeHtml(r.actorRole)}</div>` },
          { label: 'Aksi', render: r => `<code class="text-mono">${UI.escapeHtml(r.action)}</code>` },
          { label: 'Entitas', render: r => `${UI.escapeHtml(r.entityType || '-')}` },
          { label: 'Status', render: r => UI.statusBadge(r.status) },
          { label: 'Detail', render: r => `<button type="button" class="btn btn-outline btn-sm" data-audit-id="${r.id}">Lihat Diff</button>` }
        ]
      });
      UI.bindPagination(slot, (p) => { page = p; load(); });
      slot.querySelectorAll('[data-audit-id]').forEach(b => {
        b.onclick = () => {
          const item = res.data.items.find(x => x.id === b.getAttribute('data-audit-id'));
          if (!item) return;
          UI.openModal({
            title: `Detail Audit • ${item.action}`,
            subtitle: `${UI.formatDateTime(item.timestamp)} oleh ${item.actorUsername}`,
            bodyHtml: `
              <div class="stack-md">
                <div><div class="form-label">Before JSON</div><pre class="text-mono" style="background:var(--color-bg);padding:10px;border-radius:8px;overflow:auto;">${UI.escapeHtml(item.beforeJson || 'null')}</pre></div>
                <div><div class="form-label">After JSON</div><pre class="text-mono" style="background:var(--color-bg);padding:10px;border-radius:8px;overflow:auto;">${UI.escapeHtml(item.afterJson || 'null')}</pre></div>
                <div class="text-muted">Perangkat: ${UI.escapeHtml(item.clientMeta || '-')}</div>
              </div>
            `
          });
        };
      });
    }

    document.getElementById('audit-apply').onclick = () => {
      search = document.getElementById('audit-search').value;
      status = document.getElementById('audit-status').value;
      page = 1;
      load();
    };
    load();
  }

  /* ======================================================================
     4. SYSTEM SETTINGS, QUOTA MONITORING, BACKUP & RETENTION (ADMIN)
     ====================================================================== */
  async function renderSettings(outlet) {
    const [res, healthRes] = await Promise.all([
      ApiClient.call('admin.settings.list'),
      ApiClient.call('admin.system.health')
    ]);
    if (!res.success) { outlet.innerHTML = UI.errorState(res.error?.message); return; }
    const items = res.data.items;
    const health = healthRes.success ? healthRes.data : null;
    const groups = {
      GENERAL: { title: 'Pengaturan Umum Perusahaan', items: items.filter(i => i.category === 'GENERAL') },
      ATTENDANCE: { title: 'Aturan Absensi, GPS & Multi-Office', items: items.filter(i => i.category === 'ATTENDANCE') },
      SECURITY: { title: 'Keamanan Sesi & Proteksi Akun', items: items.filter(i => i.category === 'SECURITY') },
      STORAGE: { title: 'Kebijakan Retensi Data & Backup', items: items.filter(i => i.category === 'STORAGE') }
    };

    outlet.innerHTML = `
      ${health ? `
        <div class="card mb-16">
          <div class="card-header">
            <div>
              <div class="card-title">Monitoring Kuota &amp; Pemeliharaan Data</div>
              <div class="card-subtitle">Kapasitas Google Sheets (${health.totalCellsUsed.toLocaleString('id-ID')} / ${health.sheetsCellLimit.toLocaleString('id-ID')} sel • ${health.quotaUsagePercent}%)</div>
            </div>
            <div class="row-gap">
              <button type="button" class="btn btn-outline btn-sm" id="sys-run-backup">${AppIcons.get('download', 14)} Backup Spreadsheet</button>
              <button type="button" class="btn btn-secondary btn-sm" id="sys-run-archive">${AppIcons.get('refresh', 14)} Jalankan Retensi Arsip</button>
            </div>
          </div>
          <div class="card-body stack-md">
            <div style="width:100%;height:10px;background:var(--color-surface-subtle);border-radius:99px;overflow:hidden;">
              <div style="width:${Math.min(100, Math.max(2, health.quotaUsagePercent))}%;height:100%;background:var(--color-primary);"></div>
            </div>
            <div class="row-between">
              <span class="text-muted">Status Kapasitas: ${UI.statusBadge(health.status === 'HEALTHY' ? 'ACTIVE' : 'PENDING')}</span>
              <span class="text-muted">Backup Terakhir: <strong>${health.lastBackupAt ? UI.formatDateTime(health.lastBackupAt) : 'Belum pernah'}</strong></span>
            </div>
          </div>
        </div>
      ` : ''}

      <form id="sys-settings-form" class="stack-lg">
        ${Object.entries(groups).filter(([, g]) => g.items.length > 0).map(([cat, grp]) => `
          <div class="card">
            <div class="card-header">
              <div>
                <div class="card-title">${UI.escapeHtml(grp.title)}</div>
                <div class="card-subtitle">Kategori: ${cat}</div>
              </div>
            </div>
            <div class="card-body">
              <div class="grid-form-2">
                ${grp.items.map(s => `
                  <div class="form-group">
                    <label class="form-label" for="set-${s.key}">${UI.escapeHtml(s.key)}</label>
                    ${s.valueType === 'BOOLEAN'
                      ? `<select id="set-${s.key}" data-setting-key="${s.key}" class="form-control">
                           <option value="true" ${s.value === 'true' ? 'selected' : ''}>Aktif (true)</option>
                           <option value="false" ${s.value === 'false' ? 'selected' : ''}>Nonaktif (false)</option>
                         </select>`
                      : `<input type="${s.valueType === 'NUMBER' ? 'number' : 'text'}" id="set-${s.key}" data-setting-key="${s.key}" class="form-control" value="${UI.escapeHtml(s.value)}" required />`
                    }
                    <span class="form-hint">${UI.escapeHtml(s.description)}</span>
                  </div>
                `).join('')}
              </div>
            </div>
          </div>
        `).join('')}

        <div class="row-between card" style="padding:16px 20px;">
          <span class="text-muted">Rahasia seperti HMAC_SECRET dan SPREADSHEET_ID disimpan terpisah di GAS ScriptProperties.</span>
          <button type="submit" class="btn btn-primary">Simpan Perubahan Konfigurasi</button>
        </div>
      </form>
    `;

    document.getElementById('sys-run-backup')?.addEventListener('click', async () => {
      const ok = await UI.confirm({ title: 'Jalankan Backup Spreadsheet?', message: 'Salinan privat database Google Sheets akan dibuat di folder /Backups pada Google Drive.' });
      if (!ok) return;
      const r = await ApiClient.call('admin.system.runBackup');
      if (r.success) { UI.toast(`Backup "${r.data.backupName}" berhasil dibuat.`, 'success'); renderSettings(outlet); }
      else UI.toast(r.error?.message, 'error');
    });

    document.getElementById('sys-run-archive')?.addEventListener('click', async () => {
      const ok = await UI.confirm({ title: 'Arsipkan Data Lama?', message: 'Data Attendance & AuditLogs yang melewati batas hari retensi akan dipindahkan ke Spreadsheet arsip privat.' });
      if (!ok) return;
      const r = await ApiClient.call('admin.system.runArchive');
      if (r.success) { UI.toast(`Arsip selesai: ${r.data.archivedAttendanceRows} baris absensi & ${r.data.archivedAuditRows} baris audit dipindahkan.`, 'success'); renderSettings(outlet); }
      else UI.toast(r.error?.message, 'error');
    });

    document.getElementById('sys-settings-form').onsubmit = async (e) => {
      e.preventDefault();
      const ok = await UI.confirm({ title: 'Simpan Konfigurasi Sistem?', message: 'Perubahan aturan absensi dan keamanan akan langsung berlaku bagi seluruh pengguna.' });
      if (!ok) return;
      const payload = Array.from(document.querySelectorAll('[data-setting-key]')).map(el => ({
        key: el.getAttribute('data-setting-key'),
        value: el.value
      }));
      const saveRes = await ApiClient.call('admin.settings.updateBulk', { settings: payload });
      if (saveRes.success) UI.toast('Konfigurasi sistem berhasil diperbarui.', 'success');
      else UI.toast(saveRes.error?.message || 'Gagal menyimpan pengaturan.', 'error');
    };
  }

  return { renderDashboard, renderReports, renderAuditLogs, renderSettings };
})();
