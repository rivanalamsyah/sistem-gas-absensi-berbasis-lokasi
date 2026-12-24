/**
 * Router & Pengatur Shell Responsif Berbasis Role (ADMIN vs EMPLOYEE)
 */
window.AppRouter = (function () {
  const EMPLOYEE_NAV = [
    {
      group: 'Menu Utama',
      items: [
        { route: 'employee-dashboard', label: 'Dashboard', icon: 'dashboard', subtitle: 'Ringkasan kehadiran & jadwal Anda' },
        { route: 'attendance', label: 'Absensi (Check-In/Out)', icon: 'camera', subtitle: 'Validasi GPS dan swafoto kehadiran' },
        { route: 'attendance-history', label: 'Riwayat Absensi', icon: 'history', subtitle: 'Catatan check-in, check-out & jam kerja' },
        { route: 'my-schedule', label: 'Jadwal Kerja', icon: 'calendar', subtitle: 'Jadwal shift dan kalender hari libur' }
      ]
    },
    {
      group: 'Pengajuan Mandiri',
      items: [
        { route: 'leaves', label: 'Pengajuan Izin & Cuti', icon: 'fileText', subtitle: 'Ajukan izin, sakit, atau cuti tahunan' },
        { route: 'corrections', label: 'Koreksi Absensi', icon: 'edit', subtitle: 'Perbaiki catatan kehadiran yang terlewat' }
      ]
    }
  ];

  const ADMIN_NAV = [
    {
      group: 'Ringkasan & Monitoring',
      items: [
        { route: 'admin-dashboard', label: 'Dashboard Admin', icon: 'dashboard', subtitle: 'Pantau kehadiran perusahaan real-time' },
        { route: 'admin-attendance', label: 'Data Kehadiran', icon: 'clock', subtitle: 'Log absensi seluruh karyawan & foto selfie' },
        { route: 'reports', label: 'Laporan Kehadiran', icon: 'barChart', subtitle: 'Rekap bulanan, ekspor CSV & cetak' }
      ]
    },
    {
      group: 'Persetujuan',
      items: [
        { route: 'leaves', label: 'Pengajuan Izin & Cuti', icon: 'fileText', badgeKey: 'leaves', subtitle: 'Tinjau dan setujui permohonan izin' },
        { route: 'corrections', label: 'Koreksi Absensi', icon: 'edit', badgeKey: 'corrections', subtitle: 'Verifikasi pengajuan koreksi kehadiran' }
      ]
    },
    {
      group: 'Master Data & Jadwal',
      items: [
        { route: 'employees', label: 'Manajemen Karyawan', icon: 'users', subtitle: 'Kelola profil & penempatan karyawan' },
        { route: 'departments', label: 'Departemen', icon: 'briefcase', subtitle: 'Struktur unit kerja dan kepala divisi' },
        { route: 'offices', label: 'Kantor & Geofence', icon: 'building', subtitle: 'Titik koordinat GPS & radius absensi' },
        { route: 'shifts', label: 'Manajemen Shift', icon: 'clock', subtitle: 'Aturan jam masuk, pulang & toleransi' },
        { route: 'schedules', label: 'Jadwal & Hari Libur', icon: 'calendar', subtitle: 'Penugasan shift & kalender libur' }
      ]
    },
    {
      group: 'Sistem & Keamanan',
      items: [
        { route: 'users', label: 'Manajemen Akun', icon: 'lock', subtitle: 'Kelola akun login, role & reset sandi' },
        { route: 'audit-logs', label: 'Audit Logs', icon: 'shield', subtitle: 'Jejak aktivitas keamanan & mutasi data' },
        { route: 'settings', label: 'Pengaturan Sistem', icon: 'settings', subtitle: 'Konfigurasi operasional aplikasi' }
      ]
    }
  ];

  function getNavGroups() {
    return AppState.isAdmin() ? ADMIN_NAV : EMPLOYEE_NAV;
  }

  function findRouteMeta(route) {
    for (const grp of getNavGroups()) {
      const found = grp.items.find(i => i.route === route);
      if (found) return found;
    }
    return null;
  }

  function defaultRouteForRole() {
    return AppState.isAdmin() ? 'admin-dashboard' : 'employee-dashboard';
  }

  function renderSidebar() {
    const container = document.getElementById('sidebar-nav-container');
    if (!container) return;
    const groups = getNavGroups();
    container.innerHTML = groups.map(grp => `
      <div>
        <div class="nav-group-label">${UI.escapeHtml(grp.group)}</div>
        <div class="nav-list">
          ${grp.items.map(item => {
            const badgeVal = item.badgeKey ? (AppState.state.pendingCounts[item.badgeKey] || 0) : 0;
            return `
              <button type="button" class="nav-item ${AppState.state.currentRoute === item.route ? 'active' : ''}" data-route="${item.route}">
                <span class="nav-item-left">
                  ${AppIcons.get(item.icon, 18)}
                  <span>${UI.escapeHtml(item.label)}</span>
                </span>
                ${badgeVal > 0 ? `<span class="nav-badge">${badgeVal}</span>` : ''}
              </button>
            `;
          }).join('')}
        </div>
      </div>
    `).join('');

    container.querySelectorAll('[data-route]').forEach(btn => {
      btn.addEventListener('click', () => {
        closeTabletSidebar();
        navigate(btn.getAttribute('data-route'));
      });
    });
  }

  function renderMobileBottomNav() {
    const nav = document.getElementById('mobile-bottom-nav');
    if (!nav) return;
    const route = AppState.state.currentRoute;
    if (AppState.isAdmin()) {
      const totalPending = (AppState.state.pendingCounts.leaves || 0) + (AppState.state.pendingCounts.corrections || 0);
      nav.innerHTML = `
        <button type="button" class="mobile-nav-btn ${route === 'admin-dashboard' ? 'active' : ''}" data-mroute="admin-dashboard">
          ${AppIcons.get('dashboard', 20)}<span>Beranda</span>
        </button>
        <button type="button" class="mobile-nav-btn ${route === 'admin-attendance' ? 'active' : ''}" data-mroute="admin-attendance">
          ${AppIcons.get('clock', 20)}<span>Kehadiran</span>
        </button>
        <button type="button" class="mobile-nav-btn ${route === 'leaves' || route === 'corrections' ? 'active' : ''}" data-mroute="leaves">
          ${totalPending > 0 ? `<span class="mobile-nav-badge">${totalPending}</span>` : ''}
          ${AppIcons.get('fileText', 20)}<span>Persetujuan</span>
        </button>
        <button type="button" class="mobile-nav-btn ${route === 'employees' ? 'active' : ''}" data-mroute="employees">
          ${AppIcons.get('users', 20)}<span>Karyawan</span>
        </button>
        <button type="button" class="mobile-nav-btn" id="mobile-more-menu-btn">
          ${AppIcons.get('menu', 20)}<span>Lainnya</span>
        </button>
      `;
    } else {
      nav.innerHTML = `
        <button type="button" class="mobile-nav-btn ${route === 'employee-dashboard' ? 'active' : ''}" data-mroute="employee-dashboard">
          ${AppIcons.get('dashboard', 20)}<span>Beranda</span>
        </button>
        <button type="button" class="mobile-nav-btn ${route === 'attendance-history' ? 'active' : ''}" data-mroute="attendance-history">
          ${AppIcons.get('history', 20)}<span>Riwayat</span>
        </button>
        <button type="button" class="mobile-nav-btn primary-action ${route === 'attendance' ? 'active' : ''}" data-mroute="attendance">
          <span class="mobile-nav-icon-wrap">${AppIcons.get('camera', 18)}</span><span>Absen</span>
        </button>
        <button type="button" class="mobile-nav-btn ${route === 'leaves' ? 'active' : ''}" data-mroute="leaves">
          ${AppIcons.get('fileText', 20)}<span>Izin/Cuti</span>
        </button>
        <button type="button" class="mobile-nav-btn" id="mobile-more-menu-btn">
          ${AppIcons.get('more', 20)}<span>Lainnya</span>
        </button>
      `;
    }

    nav.querySelectorAll('[data-mroute]').forEach(btn => {
      btn.addEventListener('click', () => navigate(btn.getAttribute('data-mroute')));
    });
    const moreBtn = document.getElementById('mobile-more-menu-btn');
    if (moreBtn) moreBtn.addEventListener('click', openMobileMoreDrawer);
  }

  function openMobileMoreDrawer() {
    const root = document.getElementById('modal-root');
    if (!root) return;
    const groups = getNavGroups();
    root.innerHTML = `
      <div class="bottom-sheet-backdrop" id="mobile-sheet-backdrop">
        <div class="bottom-sheet">
          <div class="bottom-sheet-handle"></div>
          <div class="row-between mb-16">
            <div>
              <div style="font-size:15px;font-weight:700;color:var(--color-navy);">${UI.escapeHtml(AppState.state.session.fullName)}</div>
              <div class="text-muted">${UI.escapeHtml(AppState.state.session.roleName)} • ${UI.escapeHtml(AppState.state.session.departmentName)}</div>
            </div>
            <button type="button" class="btn btn-outline btn-sm" id="sheet-change-pwd-btn">${AppIcons.get('lock', 14)} Sandi</button>
          </div>
          <div class="stack-md">
            ${groups.map(grp => `
              <div>
                <div class="nav-group-label" style="padding-left:4px;">${UI.escapeHtml(grp.group)}</div>
                <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
                  ${grp.items.map(item => `
                    <button type="button" class="btn ${AppState.state.currentRoute === item.route ? 'btn-secondary' : 'btn-outline'} btn-sm" style="justify-content:flex-start; height:42px; overflow:hidden;" data-sheet-route="${item.route}">
                      ${AppIcons.get(item.icon, 16)}
                      <span style="overflow:hidden;text-overflow:ellipsis;">${UI.escapeHtml(item.label)}</span>
                    </button>
                  `).join('')}
                </div>
              </div>
            `).join('')}
            <button type="button" class="btn btn-danger btn-block mt-12" id="sheet-logout-btn">
              ${AppIcons.get('logout', 16)} Keluar dari Aplikasi
            </button>
          </div>
        </div>
      </div>
    `;
    root.classList.remove('app-hidden');
    document.getElementById('mobile-sheet-backdrop').onclick = (e) => {
      if (e.target.id === 'mobile-sheet-backdrop') UI.closeModal();
    };
    root.querySelectorAll('[data-sheet-route]').forEach(b => {
      b.onclick = () => {
        UI.closeModal();
        navigate(b.getAttribute('data-sheet-route'));
      };
    });
    document.getElementById('sheet-change-pwd-btn').onclick = () => {
      UI.closeModal();
      ViewsAuth.openChangePasswordModal();
    };
    document.getElementById('sheet-logout-btn').onclick = () => {
      UI.closeModal();
      ViewsAuth.handleLogout();
    };
  }

  function openTabletSidebar() {
    document.getElementById('app-sidebar')?.classList.add('open');
    document.getElementById('sidebar-backdrop')?.classList.add('open');
  }

  function closeTabletSidebar() {
    document.getElementById('app-sidebar')?.classList.remove('open');
    document.getElementById('sidebar-backdrop')?.classList.remove('open');
  }

  function updateHeaderMeta(route) {
    const meta = findRouteMeta(route);
    const titleEl = document.getElementById('header-page-title');
    const subEl = document.getElementById('header-page-subtitle');
    if (titleEl) titleEl.textContent = meta ? meta.label : 'Dashboard';
    if (subEl) subEl.textContent = meta ? meta.subtitle : '';

    const s = AppState.state.session;
    if (s) {
      const initials = (s.fullName || 'U').split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase();
      document.getElementById('header-user-avatar').textContent = initials;
      document.getElementById('header-user-name').textContent = s.fullName;
      document.getElementById('header-user-role').textContent = s.roleName;
      document.getElementById('sidebar-user-meta').textContent = `${s.employeeCode} • ${s.roleName}`;
    }
  }

  async function refreshAdminBadges() {
    if (!AppState.isAdmin()) return;
    try {
      const res = await ApiClient.call('admin.dashboard.summary');
      if (res.success && res.data && res.data.kpis) {
        AppState.state.pendingCounts.leaves = res.data.kpis.pendingLeaves || 0;
        AppState.state.pendingCounts.corrections = res.data.kpis.pendingCorrections || 0;
        renderSidebar();
        renderMobileBottomNav();
      }
    } catch (_) {}
  }

  function renderShell() {
    const authShell = document.getElementById('auth-shell');
    const appShell = document.getElementById('app-shell');
    if (!AppState.state.session) {
      GeoCamera.stopCamera();
      appShell.classList.add('app-hidden');
      authShell.classList.remove('app-hidden');
      ViewsAuth.renderLogin();
      return;
    }
    authShell.classList.add('app-hidden');
    appShell.classList.remove('app-hidden');

    let route = AppState.state.currentRoute;
    if (!findRouteMeta(route)) {
      route = defaultRouteForRole();
      AppState.state.currentRoute = route;
    }
    navigate(route);
    refreshAdminBadges();
  }

  function navigate(route) {
    GeoCamera.stopCamera();
    const meta = findRouteMeta(route);
    const target = meta ? route : defaultRouteForRole();
    AppState.state.currentRoute = target;
    renderSidebar();
    renderMobileBottomNav();
    updateHeaderMeta(target);

    const outlet = document.getElementById('page-outlet');
    if (!outlet) return;
    outlet.innerHTML = UI.skeletonPage();
    window.scrollTo({ top: 0, behavior: 'instant' });

    const handlers = {
      'employee-dashboard': () => ViewsEmployee.renderDashboard(outlet),
      'attendance': () => ViewsEmployee.renderAttendance(outlet),
      'attendance-history': () => ViewsEmployee.renderHistory(outlet),
      'my-schedule': () => ViewsEmployee.renderSchedule(outlet),
      'leaves': () => AppState.isAdmin() ? ViewsAdminApprovals.renderLeavesAdmin(outlet) : ViewsEmployee.renderLeaves(outlet),
      'corrections': () => AppState.isAdmin() ? ViewsAdminApprovals.renderCorrectionsAdmin(outlet) : ViewsEmployee.renderCorrections(outlet),
      'admin-dashboard': () => ViewsAdminDashboard.renderDashboard(outlet),
      'admin-attendance': () => ViewsAdminApprovals.renderAttendanceAll(outlet),
      'reports': () => ViewsAdminDashboard.renderReports(outlet),
      'employees': () => ViewsAdminMaster.renderEmployees(outlet),
      'departments': () => ViewsAdminMaster.renderDepartments(outlet),
      'offices': () => ViewsAdminMaster.renderOffices(outlet),
      'shifts': () => ViewsAdminMaster.renderShifts(outlet),
      'schedules': () => ViewsAdminMaster.renderSchedules(outlet),
      'users': () => ViewsAdminMaster.renderUsers(outlet),
      'audit-logs': () => ViewsAdminDashboard.renderAuditLogs(outlet),
      'settings': () => ViewsAdminDashboard.renderSettings(outlet)
    };

    const fn = handlers[target];
    if (fn) fn();
  }

  return {
    renderShell,
    navigate,
    openTabletSidebar,
    closeTabletSidebar,
    refreshAdminBadges
  };
})();
