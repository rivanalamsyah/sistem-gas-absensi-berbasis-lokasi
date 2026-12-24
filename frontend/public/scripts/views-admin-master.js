/**
 * Tampilan Admin Master Data:
 * - Employee Management
 * - Department Management
 * - Office Management (GPS & Radius)
 * - Shift Management
 * - Schedule & Holiday Management
 * - User Management
 */
window.ViewsAdminMaster = (function () {

  /* ======================================================================
     1. EMPLOYEE MANAGEMENT
     ====================================================================== */
  async function renderEmployees(outlet) {
    let search = '';
    let departmentId = '';
    let employmentStatus = '';
    let page = 1;

    const [deptRes, offRes, shiftRes] = await Promise.all([
      ApiClient.call('admin.departments.list'),
      ApiClient.call('admin.offices.list'),
      ApiClient.call('admin.shifts.list')
    ]);
    const depts = deptRes.success ? deptRes.data.items : [];
    const offices = offRes.success ? offRes.data.items : [];
    const shifts = shiftRes.success ? shiftRes.data.items : [];

    outlet.innerHTML = `
      <div class="page-toolbar">
        <div class="filter-bar">
          <input type="search" id="emp-search" class="form-control" placeholder="Cari NIK, nama, email..." />
          <select id="emp-dept-filter" class="form-control">
            <option value="">Semua Departemen</option>
            ${depts.map(d => `<option value="${d.id}">${UI.escapeHtml(d.name)}</option>`).join('')}
          </select>
          <select id="emp-stat-filter" class="form-control">
            <option value="">Semua Status</option>
            <option value="ACTIVE">Aktif</option>
            <option value="PROBATION">Masa Percobaan</option>
            <option value="SUSPENDED">Ditangguhkan</option>
            <option value="RESIGNED">Berhenti</option>
          </select>
          <button type="button" class="btn btn-outline btn-sm" id="emp-filter-btn">Filter</button>
        </div>
        <button type="button" class="btn btn-primary" id="btn-add-emp">${AppIcons.get('plus', 16)} Tambah Karyawan</button>
      </div>
      <div class="card">
        <div class="card-header">
          <div>
            <div class="card-title">Daftar Karyawan Perusahaan</div>
            <div class="card-subtitle">Kelola data kepegawaian, kantor tugas, dan shift default</div>
          </div>
        </div>
        <div id="emp-table-slot"></div>
      </div>
    `;

    function openEmpModal(emp) {
      const isEdit = Boolean(emp);
      UI.openModal({
        size: 'lg',
        title: isEdit ? `Edit Karyawan • ${emp.employeeCode}` : 'Tambah Karyawan Baru',
        bodyHtml: `
          <div class="grid-form-2">
            <div class="form-group">
              <label class="form-label">NIK / Kode Karyawan <span class="form-required">*</span></label>
              <input type="text" id="m-emp-code" class="form-control" value="${UI.escapeHtml(emp?.employeeCode || '')}" placeholder="EMP-080" ${isEdit ? 'readonly' : ''} />
            </div>
            <div class="form-group">
              <label class="form-label">Nama Lengkap <span class="form-required">*</span></label>
              <input type="text" id="m-emp-name" class="form-control" value="${UI.escapeHtml(emp?.fullName || '')}" />
            </div>
            <div class="form-group">
              <label class="form-label">Email Kerja <span class="form-required">*</span></label>
              <input type="email" id="m-emp-email" class="form-control" value="${UI.escapeHtml(emp?.email || '')}" />
            </div>
            <div class="form-group">
              <label class="form-label">Nomor Telepon</label>
              <input type="text" id="m-emp-phone" class="form-control" value="${UI.escapeHtml(emp?.phone || '')}" />
            </div>
            <div class="form-group">
              <label class="form-label">Departemen</label>
              <select id="m-emp-dept" class="form-control">
                ${depts.map(d => `<option value="${d.id}" ${emp?.departmentId === d.id ? 'selected' : ''}>${UI.escapeHtml(d.name)}</option>`).join('')}
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">Jabatan</label>
              <input type="text" id="m-emp-title" class="form-control" value="${UI.escapeHtml(emp?.jobTitle || '')}" />
            </div>
            <div class="form-group">
              <label class="form-label">Kantor Default</label>
              <select id="m-emp-off" class="form-control">
                ${offices.map(o => `<option value="${o.id}" ${emp?.defaultOfficeId === o.id ? 'selected' : ''}>${UI.escapeHtml(o.name)}</option>`).join('')}
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">Shift Default</label>
              <select id="m-emp-shift" class="form-control">
                ${shifts.map(s => `<option value="${s.id}" ${emp?.defaultShiftId === s.id ? 'selected' : ''}>${UI.escapeHtml(s.name)} (${s.startTime}–${s.endTime})</option>`).join('')}
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">Status Kepegawaian</label>
              <select id="m-emp-status" class="form-control">
                <option value="ACTIVE" ${emp?.employmentStatus === 'ACTIVE' ? 'selected' : ''}>Aktif</option>
                <option value="PROBATION" ${emp?.employmentStatus === 'PROBATION' ? 'selected' : ''}>Masa Percobaan</option>
                <option value="SUSPENDED" ${emp?.employmentStatus === 'SUSPENDED' ? 'selected' : ''}>Ditangguhkan</option>
                <option value="RESIGNED" ${emp?.employmentStatus === 'RESIGNED' ? 'selected' : ''}>Berhenti</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">Tanggal Bergabung</label>
              <input type="date" id="m-emp-join" class="form-control" value="${UI.escapeHtml(emp?.joinDate || new Date().toISOString().slice(0, 10))}" />
            </div>
          </div>
          ${!isEdit ? `
            <div style="padding:12px;border-radius:var(--radius-sm);background:var(--color-soft-blue);border:1px solid var(--color-blue-border);margin-top:6px;">
              <label class="row-gap" style="cursor:pointer;font-size:13px;font-weight:600;color:var(--color-navy);">
                <input type="checkbox" id="m-emp-create-acc" checked /> Buat akun login aplikasi secara otomatis (Role: Karyawan)
              </label>
            </div>
          ` : ''}
        `,
        footerHtml: `
          <button type="button" class="btn btn-outline" id="m-emp-cancel">Batal</button>
          <button type="button" class="btn btn-primary" id="m-emp-save">Simpan Karyawan</button>
        `,
        onMount: (root, close) => {
          root.querySelector('#m-emp-cancel').onclick = close;
          root.querySelector('#m-emp-save').onclick = async () => {
            const payload = {
              id: emp?.id,
              employeeCode: root.querySelector('#m-emp-code').value,
              fullName: root.querySelector('#m-emp-name').value,
              email: root.querySelector('#m-emp-email').value,
              phone: root.querySelector('#m-emp-phone').value,
              departmentId: root.querySelector('#m-emp-dept').value,
              jobTitle: root.querySelector('#m-emp-title').value,
              defaultOfficeId: root.querySelector('#m-emp-off').value,
              defaultShiftId: root.querySelector('#m-emp-shift').value,
              employmentStatus: root.querySelector('#m-emp-status').value,
              joinDate: root.querySelector('#m-emp-join').value,
              createAccount: !isEdit && root.querySelector('#m-emp-create-acc')?.checked
            };
            const res = await ApiClient.call('admin.employees.save', payload);
            if (res.success) {
              UI.toast('Data karyawan berhasil disimpan.', 'success');
              close();
              load();
              if (res.data && res.data.generatedTemporaryPassword) {
                UI.openModal({
                  size: 'sm',
                  title: 'Akun Karyawan Berhasil Dibuat',
                  subtitle: 'Catat kata sandi sementara ini (hanya ditampilkan satu kali).',
                  bodyHtml: `
                    <div class="stack-md">
                      <div class="row-between"><span class="text-muted">Username / Email</span><strong>${UI.escapeHtml(payload.email)}</strong></div>
                      <div style="padding:12px;border-radius:var(--radius-sm);background:var(--color-soft-blue);border:1px solid var(--color-blue-border);text-align:center;">
                        <div class="text-muted" style="font-size:11.5px;">Kata Sandi Sementara</div>
                        <code class="text-mono" style="font-size:15px;font-weight:700;color:var(--color-primary);">${UI.escapeHtml(res.data.generatedTemporaryPassword)}</code>
                      </div>
                      <p class="form-hint">Karyawan wajib mengganti kata sandi ini saat pertama kali login.</p>
                    </div>
                  `,
                  footerHtml: `<button type="button" class="btn btn-primary" onclick="UI.closeModal()">Mengerti</button>`
                });
              }
            }
            else UI.toast(res.error?.message || 'Gagal menyimpan data.', 'error');
          };
        }
      });
    }

    async function load() {
      const slot = document.getElementById('emp-table-slot');
      const res = await ApiClient.call('admin.employees.list', { search, departmentId, employmentStatus, page, pageSize: 10 });
      if (!res.success) { slot.innerHTML = UI.errorState(res.error?.message); return; }
      slot.innerHTML = UI.renderDataTable({
        rows: res.data.items,
        pagination: res.meta.pagination,
        columns: [
          { label: 'Karyawan', isMobileTitle: true, render: r => `<strong>${UI.escapeHtml(r.fullName)}</strong><div class="text-muted">${UI.escapeHtml(r.employeeCode)} • ${UI.escapeHtml(r.jobTitle)}</div>` },
          { label: 'Departemen', render: r => UI.escapeHtml(r.departmentName) },
          { label: 'Kantor & Shift', render: r => `<div>${UI.escapeHtml(r.officeName)}</div><div class="text-muted">${UI.escapeHtml(r.shiftName)}</div>` },
          { label: 'Kontak', render: r => UI.escapeHtml(r.email) },
          { label: 'Status', render: r => UI.statusBadge(r.employmentStatus) },
          { label: 'Aksi', render: r => `<button type="button" class="btn btn-outline btn-sm" data-edit-emp="${r.id}">Edit</button>` }
        ]
      });
      UI.bindPagination(slot, (p) => { page = p; load(); });
      slot.querySelectorAll('[data-edit-emp]').forEach(b => {
        b.onclick = () => openEmpModal(res.data.items.find(x => x.id === b.getAttribute('data-edit-emp')));
      });
    }

    document.getElementById('emp-filter-btn').onclick = () => {
      search = document.getElementById('emp-search').value;
      departmentId = document.getElementById('emp-dept-filter').value;
      employmentStatus = document.getElementById('emp-stat-filter').value;
      page = 1;
      load();
    };
    document.getElementById('btn-add-emp').onclick = () => openEmpModal(null);
    load();
  }

  /* ======================================================================
     2. DEPARTMENT MANAGEMENT
     ====================================================================== */
  async function renderDepartments(outlet) {
    async function load() {
      const res = await ApiClient.call('admin.departments.list');
      if (!res.success) { outlet.innerHTML = UI.errorState(res.error?.message); return; }
      const items = res.data.items;

      outlet.innerHTML = `
        <div class="page-toolbar">
          <div></div>
          <button type="button" class="btn btn-primary" id="btn-add-dept">${AppIcons.get('plus', 16)} Tambah Departemen</button>
        </div>
        <div class="card">
          <div class="card-header">
            <div><div class="card-title">Master Departemen</div><div class="card-subtitle">Struktur unit kerja perusahaan</div></div>
          </div>
          ${UI.renderDataTable({
            rows: items,
            columns: [
              { label: 'Departemen', isMobileTitle: true, render: r => `<strong>${UI.escapeHtml(r.name)}</strong><div class="text-muted">Kode: ${UI.escapeHtml(r.code)}</div>` },
              { label: 'Kepala Unit', render: r => UI.escapeHtml(r.headName) },
              { label: 'Jumlah Karyawan', render: r => `<strong>${r.memberCount}</strong> orang` },
              { label: 'Status', render: r => UI.statusBadge(r.isActive ? 'ACTIVE' : 'INACTIVE') },
              { label: 'Aksi', render: r => `<button type="button" class="btn btn-outline btn-sm" data-edit-dept="${r.id}">Edit</button>` }
            ]
          })}
        </div>
      `;

      function openDeptModal(dept) {
        UI.openModal({
          size: 'sm',
          title: dept ? 'Edit Departemen' : 'Tambah Departemen',
          bodyHtml: `
            <div class="form-group"><label class="form-label">Kode Departemen <span class="form-required">*</span></label><input type="text" id="md-code" class="form-control" value="${UI.escapeHtml(dept?.code || '')}" placeholder="MKT" /></div>
            <div class="form-group"><label class="form-label">Nama Departemen <span class="form-required">*</span></label><input type="text" id="md-name" class="form-control" value="${UI.escapeHtml(dept?.name || '')}" /></div>
            <div class="form-group"><label class="form-label">Deskripsi</label><textarea id="md-desc" class="form-control">${UI.escapeHtml(dept?.description || '')}</textarea></div>
            <div class="form-group"><label class="form-label">Status</label><select id="md-active" class="form-control"><option value="true" ${dept?.isActive !== false ? 'selected' : ''}>Aktif</option><option value="false" ${dept?.isActive === false ? 'selected' : ''}>Nonaktif</option></select></div>
          `,
          footerHtml: `<button type="button" class="btn btn-outline" id="md-cancel">Batal</button><button type="button" class="btn btn-primary" id="md-save">Simpan</button>`,
          onMount: (root, close) => {
            root.querySelector('#md-cancel').onclick = close;
            root.querySelector('#md-save').onclick = async () => {
              const r = await ApiClient.call('admin.departments.save', {
                id: dept?.id,
                code: root.querySelector('#md-code').value,
                name: root.querySelector('#md-name').value,
                description: root.querySelector('#md-desc').value,
                isActive: root.querySelector('#md-active').value === 'true'
              });
              if (r.success) { UI.toast('Departemen berhasil disimpan.', 'success'); close(); load(); }
              else UI.toast(r.error?.message, 'error');
            };
          }
        });
      }

      document.getElementById('btn-add-dept').onclick = () => openDeptModal(null);
      outlet.querySelectorAll('[data-edit-dept]').forEach(b => {
        b.onclick = () => openDeptModal(items.find(x => x.id === b.getAttribute('data-edit-dept')));
      });
    }
    load();
  }

  /* ======================================================================
     3. OFFICE MANAGEMENT (GPS & RADIUS)
     ====================================================================== */
  async function renderOffices(outlet) {
    async function load() {
      const res = await ApiClient.call('admin.offices.list');
      if (!res.success) { outlet.innerHTML = UI.errorState(res.error?.message); return; }
      const items = res.data.items;

      outlet.innerHTML = `
        <div class="page-toolbar">
          <div></div>
          <button type="button" class="btn btn-primary" id="btn-add-off">${AppIcons.get('plus', 16)} Tambah Lokasi Kantor</button>
        </div>
        <div class="card">
          <div class="card-header">
            <div><div class="card-title">Konfigurasi Kantor &amp; Geofence GPS</div><div class="card-subtitle">Titik koordinat pusat dan radius toleransi absensi</div></div>
          </div>
          ${UI.renderDataTable({
            rows: items,
            columns: [
              { label: 'Lokasi Kantor', isMobileTitle: true, render: r => `<strong>${UI.escapeHtml(r.name)}</strong><div class="text-muted">${UI.escapeHtml(r.code)} • ${UI.escapeHtml(r.address)}</div>` },
              { label: 'Koordinat GPS', render: r => `<span class="text-mono">${r.latitude}, ${r.longitude}</span>` },
              { label: 'Radius Geofence', render: r => `<span class="badge badge-blue">${r.radiusMeters} meter</span>` },
              { label: 'Zona Waktu', render: r => UI.escapeHtml(r.timezone) },
              { label: 'Status', render: r => UI.statusBadge(r.isActive ? 'ACTIVE' : 'INACTIVE') },
              { label: 'Aksi', render: r => `<button type="button" class="btn btn-outline btn-sm" data-edit-off="${r.id}">Edit</button>` }
            ]
          })}
        </div>
      `;

      function openOfficeModal(off) {
        UI.openModal({
          title: off ? `Edit Kantor • ${off.code}` : 'Tambah Lokasi Kantor Baru',
          bodyHtml: `
            <div class="grid-form-2">
              <div class="form-group"><label class="form-label">Kode Kantor <span class="form-required">*</span></label><input type="text" id="mo-code" class="form-control" value="${UI.escapeHtml(off?.code || '')}" placeholder="BR-MDN" /></div>
              <div class="form-group"><label class="form-label">Nama Kantor <span class="form-required">*</span></label><input type="text" id="mo-name" class="form-control" value="${UI.escapeHtml(off?.name || '')}" /></div>
            </div>
            <div class="form-group"><label class="form-label">Alamat Fisik</label><input type="text" id="mo-addr" class="form-control" value="${UI.escapeHtml(off?.address || '')}" /></div>
            <div class="grid-form-2">
              <div class="form-group"><label class="form-label">Latitude <span class="form-required">*</span></label><input type="number" step="0.000001" id="mo-lat" class="form-control" value="${off?.latitude ?? -6.2246}" /></div>
              <div class="form-group"><label class="form-label">Longitude <span class="form-required">*</span></label><input type="number" step="0.000001" id="mo-lng" class="form-control" value="${off?.longitude ?? 106.8097}" /></div>
            </div>
            <div class="mb-16">
              <button type="button" class="btn btn-secondary btn-sm" id="mo-use-gps">${AppIcons.get('mapPin', 14)} Ambil Koordinat Lokasi Perangkat Ini</button>
            </div>
            <div class="grid-form-2">
              <div class="form-group"><label class="form-label">Radius Absensi (meter) <span class="form-required">*</span></label><input type="number" min="10" max="5000" id="mo-rad" class="form-control" value="${off?.radiusMeters ?? 150}" /></div>
              <div class="form-group"><label class="form-label">Status</label><select id="mo-active" class="form-control"><option value="true" ${off?.isActive !== false ? 'selected' : ''}>Aktif</option><option value="false" ${off?.isActive === false ? 'selected' : ''}>Nonaktif</option></select></div>
            </div>
            <div id="mo-map-preview" style="margin-top:6px;"></div>
          `,
          footerHtml: `<button type="button" class="btn btn-outline" id="mo-cancel">Batal</button><button type="button" class="btn btn-primary" id="mo-save">Simpan Lokasi</button>`,
          onMount: (root, close) => {
            function drawOfficeMap() {
              MapVisualizer.render('mo-map-preview', {
                officeName: root.querySelector('#mo-name').value || 'Lokasi Kantor',
                officeLat: Number(root.querySelector('#mo-lat').value || -6.2246),
                officeLng: Number(root.querySelector('#mo-lng').value || 106.8097),
                radiusMeters: Number(root.querySelector('#mo-rad').value || 150),
                height: '180px'
              });
            }
            drawOfficeMap();
            ['#mo-lat', '#mo-lng', '#mo-rad', '#mo-name'].forEach(sel => {
              root.querySelector(sel).addEventListener('change', drawOfficeMap);
            });
            root.querySelector('#mo-use-gps').onclick = async () => {
              try {
                const pos = await GeoCamera.getCurrentLocation();
                root.querySelector('#mo-lat').value = pos.latitude;
                root.querySelector('#mo-lng').value = pos.longitude;
                drawOfficeMap();
                UI.toast('Koordinat GPS perangkat berhasil diisikan.', 'success');
              } catch (e) { UI.toast(e.message, 'error'); }
            };
            root.querySelector('#mo-cancel').onclick = close;
            root.querySelector('#mo-save').onclick = async () => {
              const r = await ApiClient.call('admin.offices.save', {
                id: off?.id,
                code: root.querySelector('#mo-code').value,
                name: root.querySelector('#mo-name').value,
                address: root.querySelector('#mo-addr').value,
                latitude: root.querySelector('#mo-lat').value,
                longitude: root.querySelector('#mo-lng').value,
                radiusMeters: root.querySelector('#mo-rad').value,
                isActive: root.querySelector('#mo-active').value === 'true'
              });
              if (r.success) { UI.toast('Lokasi kantor berhasil disimpan.', 'success'); close(); load(); }
              else UI.toast(r.error?.message, 'error');
            };
          }
        });
      }

      document.getElementById('btn-add-off').onclick = () => openOfficeModal(null);
      outlet.querySelectorAll('[data-edit-off]').forEach(b => {
        b.onclick = () => openOfficeModal(items.find(x => x.id === b.getAttribute('data-edit-off')));
      });
    }
    load();
  }

  /* ======================================================================
     4. SHIFT MANAGEMENT
     ====================================================================== */
  async function renderShifts(outlet) {
    async function load() {
      const res = await ApiClient.call('admin.shifts.list');
      if (!res.success) { outlet.innerHTML = UI.errorState(res.error?.message); return; }
      const items = res.data.items;

      outlet.innerHTML = `
        <div class="page-toolbar">
          <div></div>
          <button type="button" class="btn btn-primary" id="btn-add-shift">${AppIcons.get('plus', 16)} Tambah Shift Kerja</button>
        </div>
        <div class="card">
          <div class="card-header"><div><div class="card-title">Master Shift &amp; Toleransi Kerja</div><div class="card-subtitle">Definisi jam masuk, jam pulang, dan batas keterlambatan</div></div></div>
          ${UI.renderDataTable({
            rows: items,
            columns: [
              { label: 'Nama Shift', isMobileTitle: true, render: r => `<strong>${UI.escapeHtml(r.name)}</strong><div class="text-muted">${UI.escapeHtml(r.code)} ${r.isOvernight ? '• Lintas Hari' : ''}</div>` },
              { label: 'Jam Kerja', render: r => `<strong>${r.startTime} – ${r.endTime}</strong>` },
              { label: 'Toleransi Telat', render: r => `${r.gracePeriodMinutes} menit` },
              { label: 'Istirahat', render: r => `${r.breakDurationMinutes} menit` },
              { label: 'Status', render: r => UI.statusBadge(r.isActive ? 'ACTIVE' : 'INACTIVE') },
              { label: 'Aksi', render: r => `<button type="button" class="btn btn-outline btn-sm" data-edit-shift="${r.id}">Edit</button>` }
            ]
          })}
        </div>
      `;

      function openShiftModal(sh) {
        UI.openModal({
          title: sh ? `Edit Shift • ${sh.code}` : 'Tambah Shift Kerja',
          bodyHtml: `
            <div class="grid-form-2">
              <div class="form-group"><label class="form-label">Kode Shift <span class="form-required">*</span></label><input type="text" id="ms-code" class="form-control" value="${UI.escapeHtml(sh?.code || '')}" placeholder="SHF-SORE" /></div>
              <div class="form-group"><label class="form-label">Nama Shift <span class="form-required">*</span></label><input type="text" id="ms-name" class="form-control" value="${UI.escapeHtml(sh?.name || '')}" /></div>
              <div class="form-group"><label class="form-label">Jam Masuk <span class="form-required">*</span></label><input type="time" id="ms-start" class="form-control" value="${sh?.startTime || '08:00'}" /></div>
              <div class="form-group"><label class="form-label">Jam Pulang <span class="form-required">*</span></label><input type="time" id="ms-end" class="form-control" value="${sh?.endTime || '17:00'}" /></div>
              <div class="form-group"><label class="form-label">Toleransi Telat (menit)</label><input type="number" id="ms-grace" class="form-control" value="${sh?.gracePeriodMinutes ?? 15}" /></div>
              <div class="form-group"><label class="form-label">Durasi Istirahat (menit)</label><input type="number" id="ms-break" class="form-control" value="${sh?.breakDurationMinutes ?? 60}" /></div>
            </div>
          `,
          footerHtml: `<button type="button" class="btn btn-outline" id="ms-cancel">Batal</button><button type="button" class="btn btn-primary" id="ms-save">Simpan Shift</button>`,
          onMount: (root, close) => {
            root.querySelector('#ms-cancel').onclick = close;
            root.querySelector('#ms-save').onclick = async () => {
              const r = await ApiClient.call('admin.shifts.save', {
                id: sh?.id,
                code: root.querySelector('#ms-code').value,
                name: root.querySelector('#ms-name').value,
                startTime: root.querySelector('#ms-start').value,
                endTime: root.querySelector('#ms-end').value,
                gracePeriodMinutes: root.querySelector('#ms-grace').value,
                breakDurationMinutes: root.querySelector('#ms-break').value
              });
              if (r.success) { UI.toast('Shift berhasil disimpan.', 'success'); close(); load(); }
              else UI.toast(r.error?.message, 'error');
            };
          }
        });
      }

      document.getElementById('btn-add-shift').onclick = () => openShiftModal(null);
      outlet.querySelectorAll('[data-edit-shift]').forEach(b => {
        b.onclick = () => openShiftModal(items.find(x => x.id === b.getAttribute('data-edit-shift')));
      });
    }
    load();
  }

  /* ======================================================================
     5. SCHEDULE & HOLIDAY MANAGEMENT
     ====================================================================== */
  async function renderSchedules(outlet) {
    let activeTab = 'schedules';
    const [empRes, offRes, shiftRes] = await Promise.all([
      ApiClient.call('admin.employees.list', { pageSize: 100 }),
      ApiClient.call('admin.offices.list'),
      ApiClient.call('admin.shifts.list')
    ]);
    const employees = empRes.success ? empRes.data.items : [];
    const offices = offRes.success ? offRes.data.items : [];
    const shifts = shiftRes.success ? shiftRes.data.items : [];

    async function load() {
      const res = await ApiClient.call('admin.schedules.list');
      if (!res.success) { outlet.innerHTML = UI.errorState(res.error?.message); return; }
      const { items, holidays } = res.data;

      outlet.innerHTML = `
        <div class="page-toolbar">
          <div class="tabs">
            <button type="button" class="tab-btn ${activeTab === 'schedules' ? 'active' : ''}" id="tab-sched">Jadwal Karyawan (${items.length})</button>
            <button type="button" class="tab-btn ${activeTab === 'holidays' ? 'active' : ''}" id="tab-hol">Kalender Hari Libur (${holidays.length})</button>
          </div>
          ${activeTab === 'schedules'
            ? `<button type="button" class="btn btn-primary" id="btn-bulk-sched">${AppIcons.get('plus', 16)} Tetapkan Jadwal Massal</button>`
            : `<button type="button" class="btn btn-primary" id="btn-add-hol">${AppIcons.get('plus', 16)} Tambah Hari Libur</button>`
          }
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <div class="card-title">${activeTab === 'schedules' ? 'Penugasan Jadwal Kerja' : 'Kalender Hari Libur Nasional &amp; Perusahaan'}</div>
              <div class="card-subtitle">${activeTab === 'schedules' ? 'Override shift dan kantor tugas karyawan pada tanggal spesifik' : 'Hari libur mengecualikan kewajiban absensi reguler'}</div>
            </div>
          </div>
          ${activeTab === 'schedules'
            ? UI.renderDataTable({
                rows: items,
                columns: [
                  { label: 'Tanggal', isMobileTitle: true, render: r => `<strong>${UI.formatDate(r.workDate)}</strong>` },
                  { label: 'Karyawan', render: r => `${UI.escapeHtml(r.employeeName)} <span class="text-muted">(${UI.escapeHtml(r.employeeCode)})</span>` },
                  { label: 'Shift', render: r => UI.escapeHtml(r.shiftName) },
                  { label: 'Kantor', render: r => UI.escapeHtml(r.officeName) },
                  { label: 'Tipe', render: r => `<span class="badge badge-blue">${UI.escapeHtml(r.scheduleType)}</span>` }
                ]
              })
            : UI.renderDataTable({
                rows: holidays,
                columns: [
                  { label: 'Tanggal', isMobileTitle: true, render: r => `<strong>${UI.formatDate(r.holidayDate)}</strong>` },
                  { label: 'Nama Hari Libur', render: r => UI.escapeHtml(r.name) },
                  { label: 'Kategori', render: r => `<span class="badge ${r.holidayType === 'NATIONAL' ? 'badge-red' : 'badge-blue'}">${r.holidayType === 'NATIONAL' ? 'Nasional' : 'Perusahaan'}</span>` },
                  { label: 'Cakupan', render: r => r.appliesToAllOffices ? 'Semua Kantor' : 'Kantor Tertentu' },
                  { label: 'Aksi', render: r => `<button type="button" class="btn btn-outline btn-sm" data-del-hol="${r.id}">Hapus</button>` }
                ]
              })
          }
        </div>
      `;

      document.getElementById('tab-sched').onclick = () => { activeTab = 'schedules'; load(); };
      document.getElementById('tab-hol').onclick = () => { activeTab = 'holidays'; load(); };

      document.getElementById('btn-bulk-sched')?.addEventListener('click', () => {
        const today = new Date().toISOString().slice(0, 10);
        UI.openModal({
          title: 'Tetapkan Jadwal Kerja Massal',
          bodyHtml: `
            <div class="form-group">
              <label class="form-label">Pilih Karyawan <span class="form-required">*</span></label>
              <div style="max-height:140px;overflow:auto;border:1px solid var(--color-border);border-radius:var(--radius-sm);padding:8px;" class="stack-sm">
                ${employees.map(e => `<label class="row-gap" style="font-size:13px;"><input type="checkbox" class="bulk-emp-cb" value="${e.id}" checked /> ${UI.escapeHtml(e.fullName)} (${UI.escapeHtml(e.employeeCode)})</label>`).join('')}
              </div>
            </div>
            <div class="grid-form-2">
              <div class="form-group"><label class="form-label">Dari Tanggal</label><input type="date" id="bs-start" class="form-control" value="${today}" /></div>
              <div class="form-group"><label class="form-label">Sampai Tanggal</label><input type="date" id="bs-end" class="form-control" value="${today}" /></div>
              <div class="form-group"><label class="form-label">Shift</label><select id="bs-shift" class="form-control">${shifts.map(s => `<option value="${s.id}">${UI.escapeHtml(s.name)}</option>`).join('')}</select></div>
              <div class="form-group"><label class="form-label">Kantor</label><select id="bs-off" class="form-control">${offices.map(o => `<option value="${o.id}">${UI.escapeHtml(o.name)}</option>`).join('')}</select></div>
            </div>
          `,
          footerHtml: `<button type="button" class="btn btn-outline" id="bs-cancel">Batal</button><button type="button" class="btn btn-primary" id="bs-save">Terapkan Jadwal</button>`,
          onMount: (root, close) => {
            root.querySelector('#bs-cancel').onclick = close;
            root.querySelector('#bs-save').onclick = async () => {
              const empIds = Array.from(root.querySelectorAll('.bulk-emp-cb:checked')).map(c => c.value);
              const r = await ApiClient.call('admin.schedules.bulkAssign', {
                employeeIds: empIds,
                startDate: root.querySelector('#bs-start').value,
                endDate: root.querySelector('#bs-end').value,
                shiftId: root.querySelector('#bs-shift').value,
                officeId: root.querySelector('#bs-off').value
              });
              if (r.success) { UI.toast(`${r.data.assignedCount} jadwal kerja berhasil ditetapkan.`, 'success'); close(); load(); }
              else UI.toast(r.error?.message, 'error');
            };
          }
        });
      });

      document.getElementById('btn-add-hol')?.addEventListener('click', () => {
        UI.openModal({
          size: 'sm',
          title: 'Tambah Hari Libur',
          bodyHtml: `
            <div class="form-group"><label class="form-label">Tanggal Libur <span class="form-required">*</span></label><input type="date" id="mh-date" class="form-control" required /></div>
            <div class="form-group"><label class="form-label">Nama Hari Libur <span class="form-required">*</span></label><input type="text" id="mh-name" class="form-control" placeholder="Cuti Bersama" required /></div>
            <div class="form-group"><label class="form-label">Kategori</label><select id="mh-type" class="form-control"><option value="NATIONAL">Libur Nasional</option><option value="COMPANY">Libur Perusahaan</option></select></div>
          `,
          footerHtml: `<button type="button" class="btn btn-outline" id="mh-cancel">Batal</button><button type="button" class="btn btn-primary" id="mh-save">Simpan</button>`,
          onMount: (root, close) => {
            root.querySelector('#mh-cancel').onclick = close;
            root.querySelector('#mh-save').onclick = async () => {
              const r = await ApiClient.call('admin.holidays.save', {
                holidayDate: root.querySelector('#mh-date').value,
                name: root.querySelector('#mh-name').value,
                holidayType: root.querySelector('#mh-type').value
              });
              if (r.success) { UI.toast('Hari libur berhasil ditambahkan.', 'success'); close(); load(); }
              else UI.toast(r.error?.message, 'error');
            };
          }
        });
      });

      outlet.querySelectorAll('[data-del-hol]').forEach(b => {
        b.onclick = async () => {
          const ok = await UI.confirm({ title: 'Hapus Hari Libur?', message: 'Tanggal ini akan kembali dihitung sebagai hari kerja reguler.', danger: true });
          if (!ok) return;
          await ApiClient.call('admin.holidays.delete', { id: b.getAttribute('data-del-hol') });
          UI.toast('Hari libur dihapus.', 'info');
          load();
        };
      });
    }
    load();
  }

  /* ======================================================================
     6. USER MANAGEMENT (HANYA 2 ROLE: ADMIN & EMPLOYEE)
     ====================================================================== */
  async function renderUsers(outlet) {
    async function load() {
      const res = await ApiClient.call('admin.users.list');
      if (!res.success) { outlet.innerHTML = UI.errorState(res.error?.message); return; }
      const items = res.data.items;

      outlet.innerHTML = `
        <div class="card">
          <div class="card-header">
            <div>
              <div class="card-title">Manajemen Akun &amp; Role Pengguna</div>
              <div class="card-subtitle">Sistem memberlakukan tepat dua role: Administrator (ADMIN) dan Karyawan (EMPLOYEE)</div>
            </div>
          </div>
          ${UI.renderDataTable({
            rows: items,
            columns: [
              { label: 'Pengguna', isMobileTitle: true, render: r => `<strong>${UI.escapeHtml(r.fullName)}</strong><div class="text-muted">${UI.escapeHtml(r.username)} (${UI.escapeHtml(r.employeeCode)})</div>` },
              { label: 'Role', render: r => UI.statusBadge(r.roleCode) },
              { label: 'Status Akun', render: r => UI.statusBadge(r.status) },
              { label: 'Login Terakhir', render: r => UI.formatDateTime(r.lastLoginAt) },
              {
                label: 'Aksi',
                render: r => `
                  <div class="row-gap">
                    <button type="button" class="btn btn-outline btn-sm" data-edit-user="${r.id}">Ubah Role/Status</button>
                    <button type="button" class="btn btn-ghost btn-sm" data-reset-user="${r.id}">Reset Sandi</button>
                  </div>
                `
              }
            ]
          })}
        </div>
      `;

      outlet.querySelectorAll('[data-edit-user]').forEach(b => {
        b.onclick = () => {
          const u = items.find(x => x.id === b.getAttribute('data-edit-user'));
          UI.openModal({
            size: 'sm',
            title: `Kelola Akun • ${u.fullName}`,
            bodyHtml: `
              <div class="form-group">
                <label class="form-label">Role Akses</label>
                <select id="mu-role" class="form-control">
                  <option value="EMPLOYEE" ${u.roleCode === 'EMPLOYEE' ? 'selected' : ''}>Karyawan (EMPLOYEE)</option>
                  <option value="ADMIN" ${u.roleCode === 'ADMIN' ? 'selected' : ''}>Administrator (ADMIN)</option>
                </select>
              </div>
              <div class="form-group">
                <label class="form-label">Status Akun</label>
                <select id="mu-stat" class="form-control">
                  <option value="ACTIVE" ${u.status === 'ACTIVE' ? 'selected' : ''}>Aktif</option>
                  <option value="LOCKED" ${u.status === 'LOCKED' ? 'selected' : ''}>Terkunci</option>
                  <option value="INACTIVE" ${u.status === 'INACTIVE' ? 'selected' : ''}>Nonaktif</option>
                </select>
              </div>
            `,
            footerHtml: `<button type="button" class="btn btn-outline" id="mu-cancel">Batal</button><button type="button" class="btn btn-primary" id="mu-save">Simpan</button>`,
            onMount: (root, close) => {
              root.querySelector('#mu-cancel').onclick = close;
              root.querySelector('#mu-save').onclick = async () => {
                const r = await ApiClient.call('admin.users.updateStatusAndRole', {
                  userId: u.id,
                  roleCode: root.querySelector('#mu-role').value,
                  status: root.querySelector('#mu-stat').value
                });
                if (r.success) { UI.toast('Akun pengguna berhasil diperbarui.', 'success'); close(); load(); }
                else UI.toast(r.error?.message, 'error');
              };
            }
          });
        };
      });

      outlet.querySelectorAll('[data-reset-user]').forEach(b => {
        b.onclick = async () => {
          const u = items.find(x => x.id === b.getAttribute('data-reset-user'));
          const ok = await UI.confirm({
            title: 'Reset Kata Sandi Pengguna?',
            message: `Akun ${u.username} akan dibuka kuncinya (jika terkunci) dan dipaksa mengganti sandi saat login berikutnya.`
          });
          if (!ok) return;
          const r = await ApiClient.call('admin.users.resetPassword', { userId: u.id });
          if (r.success) {
            UI.toast('Kata sandi berhasil direset dan akun diaktifkan.', 'success');
            load();
            if (r.data && r.data.temporaryPassword) {
              UI.openModal({
                size: 'sm',
                title: 'Kata Sandi Sementara Baru',
                subtitle: `Akun: ${u.username}`,
                bodyHtml: `
                  <div class="stack-md">
                    <div style="padding:12px;border-radius:var(--radius-sm);background:var(--color-soft-blue);border:1px solid var(--color-blue-border);text-align:center;">
                      <div class="text-muted" style="font-size:11.5px;">Berikan ke Pengguna (Tampil 1x)</div>
                      <code class="text-mono" style="font-size:15px;font-weight:700;color:var(--color-primary);">${UI.escapeHtml(r.data.temporaryPassword)}</code>
                    </div>
                  </div>
                `,
                footerHtml: `<button type="button" class="btn btn-primary" onclick="UI.closeModal()">Tutup</button>`
              });
            }
          }
        };
      });
    }
    load();
  }

  return { renderEmployees, renderDepartments, renderOffices, renderShifts, renderSchedules, renderUsers };
})();
