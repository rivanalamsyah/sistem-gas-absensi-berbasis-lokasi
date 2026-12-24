/**
 * Utilitas Komponen UI Reusable (Toast, Modal, ConfirmDialog, Table/CardList, Pagination, Skeleton, Empty/Error)
 */
window.UI = (function () {
  function escapeHtml(val) {
    if (val === null || val === undefined) return '';
    return String(val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatDate(isoOrYmd) {
    if (!isoOrYmd) return '-';
    const d = new Date(isoOrYmd.length === 10 ? isoOrYmd + 'T00:00:00+07:00' : isoOrYmd);
    if (isNaN(d.getTime())) return escapeHtml(isoOrYmd);
    return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  function formatDateTime(iso) {
    if (!iso) return '-';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return escapeHtml(iso);
    return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }) +
      ' ' + d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  }

  function formatTime(iso) {
    if (!iso) return '-';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return escapeHtml(iso);
    return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  }

  function formatDuration(minutes) {
    const m = Number(minutes || 0);
    if (!m) return '0j 0m';
    const hrs = Math.floor(m / 60);
    const mins = m % 60;
    return `${hrs}j ${mins}m`;
  }

  function statusBadge(status) {
    const map = {
      PRESENT: ['Hadir', 'badge-green'],
      LATE: ['Terlambat', 'badge-amber'],
      HALF_DAY: ['Setengah Hari', 'badge-amber'],
      ABSENT: ['Tidak Hadir', 'badge-red'],
      ON_LEAVE: ['Izin / Cuti', 'badge-blue'],
      CORRECTED: ['Dikoreksi', 'badge-blue'],
      PENDING: ['Menunggu', 'badge-amber'],
      APPROVED: ['Disetujui', 'badge-green'],
      REJECTED: ['Ditolak', 'badge-red'],
      CANCELLED: ['Dibatalkan', 'badge-gray'],
      ACTIVE: ['Aktif', 'badge-green'],
      PROBATION: ['Masa Percobaan', 'badge-blue'],
      LOCKED: ['Terkunci', 'badge-red'],
      INACTIVE: ['Nonaktif', 'badge-gray'],
      SUSPENDED: ['Ditangguhkan', 'badge-amber'],
      RESIGNED: ['Berhenti', 'badge-gray'],
      ADMIN: ['Administrator', 'badge-blue'],
      EMPLOYEE: ['Karyawan', 'badge-gray'],
      SUCCESS: ['Berhasil', 'badge-green'],
      FAILURE: ['Gagal', 'badge-amber'],
      DENIED: ['Ditolak Akses', 'badge-red'],
      ANNUAL_LEAVE: ['Cuti Tahunan', 'badge-blue'],
      SICK: ['Sakit', 'badge-amber'],
      PERMIT: ['Izin Khusus', 'badge-blue'],
      UNPAID: ['Izin Tanpa Upah', 'badge-gray'],
      MISSED_CHECKIN: ['Lupa Check-In', 'badge-amber'],
      MISSED_CHECKOUT: ['Lupa Check-Out', 'badge-amber'],
      TIME_ADJUSTMENT: ['Penyesuaian Jam', 'badge-blue'],
      LOCATION_ISSUE: ['Kendala Lokasi GPS', 'badge-blue']
    };
    const entry = map[status] || [status || '-', 'badge-gray'];
    return `<span class="badge ${entry[1]}">${escapeHtml(entry[0])}</span>`;
  }

  /* Toast Notification */
  function toast(message, type, title) {
    const stack = document.getElementById('toast-stack');
    if (!stack) return;
    const kind = type || 'info';
    const iconName = kind === 'success' ? 'checkCircle' : kind === 'error' ? 'xCircle' : kind === 'warning' ? 'alertTriangle' : 'activity';
    const defaultTitles = {
      success: 'Berhasil',
      error: 'Terjadi Kesalahan',
      warning: 'Perhatian',
      info: 'Informasi'
    };
    const el = document.createElement('div');
    el.className = `toast-item ${kind}`;
    el.innerHTML = `
      <div style="color: var(--color-${kind === 'info' ? 'primary' : kind === 'error' ? 'danger' : kind}); flex-shrink:0; margin-top:2px;">
        ${AppIcons.get(iconName, 18)}
      </div>
      <div style="flex:1; min-width:0;">
        <div style="font-size:13px; font-weight:700; color:var(--color-navy);">${escapeHtml(title || defaultTitles[kind])}</div>
        <div style="font-size:12.5px; color:var(--color-text-secondary); margin-top:2px;">${escapeHtml(message)}</div>
      </div>
      <button type="button" class="btn-ghost" style="border:none; cursor:pointer; padding:2px; border-radius:4px;" aria-label="Tutup notifikasi">
        ${AppIcons.get('x', 15)}
      </button>
    `;
    el.querySelector('button').onclick = () => el.remove();
    stack.appendChild(el);
    setTimeout(() => {
      if (el.parentNode) el.remove();
    }, 4200);
  }

  /* Modal Dialog */
  function openModal(options) {
    const root = document.getElementById('modal-root');
    if (!root) return;
    const sizeClass = options.size === 'lg' ? 'modal-lg' : options.size === 'sm' ? 'modal-sm' : '';
    root.innerHTML = `
      <div class="modal-backdrop" id="active-modal-backdrop" role="dialog" aria-modal="true">
        <div class="modal-dialog ${sizeClass}">
          <div class="modal-header">
            <div>
              <h3 class="modal-title">${escapeHtml(options.title || '')}</h3>
              ${options.subtitle ? `<p class="card-subtitle">${escapeHtml(options.subtitle)}</p>` : ''}
            </div>
            <button type="button" class="btn btn-ghost btn-sm" id="modal-close-btn" aria-label="Tutup dialog" style="padding:6px; min-height:32px;">
              ${AppIcons.get('x', 18)}
            </button>
          </div>
          <div class="modal-body" id="modal-body-slot">${options.bodyHtml || ''}</div>
          ${options.footerHtml ? `<div class="modal-footer" id="modal-footer-slot">${options.footerHtml}</div>` : ''}
        </div>
      </div>
    `;
    root.classList.remove('app-hidden');

    const closeFn = () => closeModal();
    document.getElementById('modal-close-btn').onclick = closeFn;
    document.getElementById('active-modal-backdrop').onclick = (e) => {
      if (e.target.id === 'active-modal-backdrop' && options.closeOnBackdrop !== false) closeFn();
    };
    if (typeof options.onMount === 'function') {
      options.onMount(root, closeFn);
    }
  }

  function closeModal() {
    const root = document.getElementById('modal-root');
    if (!root) return;
    root.innerHTML = '';
    root.classList.add('app-hidden');
  }

  /* Confirmation Dialog */
  function confirm(options) {
    return new Promise((resolve) => {
      const confirmBtnClass = options.danger ? 'btn-danger' : 'btn-primary';
      openModal({
        size: 'sm',
        title: options.title || 'Konfirmasi Tindakan',
        bodyHtml: `
          <div class="stack-md">
            <p style="font-size:13.5px; color:var(--color-text-secondary); line-height:1.6;">
              ${options.htmlMessage || escapeHtml(options.message || 'Apakah Anda yakin ingin melanjutkan?')}
            </p>
            ${options.detailsHtml || ''}
          </div>
        `,
        footerHtml: `
          <button type="button" class="btn btn-outline" id="confirm-cancel-btn">${escapeHtml(options.cancelText || 'Batal')}</button>
          <button type="button" class="btn ${confirmBtnClass}" id="confirm-ok-btn">${escapeHtml(options.confirmText || 'Ya, Lanjutkan')}</button>
        `,
        onMount: (root, close) => {
          root.querySelector('#confirm-cancel-btn').onclick = () => { close(); resolve(false); };
          root.querySelector('#confirm-ok-btn').onclick = () => { close(); resolve(true); };
        }
      });
    });
  }

  /* Skeleton Loader */
  function skeletonPage() {
    return `
      <div class="stack-lg">
        <div class="grid-kpi">
          ${[1, 2, 3, 4].map(() => `<div class="kpi-card"><div class="skeleton" style="height:14px;width:45%;"></div><div class="skeleton" style="height:30px;width:60%;"></div><div class="skeleton" style="height:12px;width:75%;"></div></div>`).join('')}
        </div>
        <div class="card">
          <div class="card-body stack-md">
            <div class="skeleton" style="height:20px;width:30%;"></div>
            <div class="skeleton" style="height:140px;width:100%;"></div>
          </div>
        </div>
      </div>
    `;
  }

  function emptyState(title, desc, actionHtml) {
    return `
      <div class="state-box">
        <div class="state-icon">${AppIcons.get('fileText', 24)}</div>
        <div class="state-title">${escapeHtml(title || 'Belum Ada Data')}</div>
        <div class="state-desc">${escapeHtml(desc || 'Data yang Anda cari belum tersedia saat ini.')}</div>
        ${actionHtml ? `<div class="mt-12">${actionHtml}</div>` : ''}
      </div>
    `;
  }

  function errorState(message, retryId) {
    return `
      <div class="state-box">
        <div class="state-icon error">${AppIcons.get('alertTriangle', 24)}</div>
        <div class="state-title">Gagal Memuat Data</div>
        <div class="state-desc">${escapeHtml(message || 'Terjadi kendala saat mengambil data dari server.')}</div>
        ${retryId ? `<button type="button" class="btn btn-outline btn-sm mt-12" id="${retryId}">${AppIcons.get('refresh', 15)} Coba Lagi</button>` : ''}
      </div>
    `;
  }

  /**
   * Render Tabel Responsif (Desktop Table + Smartphone Structured Cards) + Pagination
   */
  function renderDataTable(config) {
    const rows = config.rows || [];
    if (!rows.length) {
      return emptyState(config.emptyTitle || 'Tidak Ada Data', config.emptyDesc || 'Sesuaikan filter atau tambahkan data baru.');
    }

    const headersHtml = config.columns.map(col => `<th>${escapeHtml(col.label)}</th>`).join('');
    const bodyHtml = rows.map(row => `
      <tr>
        ${config.columns.map(col => `<td>${col.render ? col.render(row) : escapeHtml(row[col.key])}</td>`).join('')}
      </tr>
    `).join('');

    const mobileCardsHtml = rows.map(row => `
      <div class="mobile-data-card">
        ${config.columns.map(col => {
          if (col.hideOnMobile) return '';
          const val = col.render ? col.render(row) : escapeHtml(row[col.key]);
          if (col.isMobileTitle) {
            return `<div style="font-weight:700; font-size:14px; color:var(--color-navy); border-bottom:1px solid var(--color-border); padding-bottom:8px;">${val}</div>`;
          }
          return `
            <div class="mobile-data-card-row">
              <span class="mobile-data-card-label">${escapeHtml(col.label)}</span>
              <span class="mobile-data-card-val">${val}</span>
            </div>
          `;
        }).join('')}
      </div>
    `).join('');

    let paginationHtml = '';
    if (config.pagination) {
      const p = config.pagination;
      const startItem = (p.page - 1) * p.pageSize + 1;
      const endItem = Math.min(p.page * p.pageSize, p.totalItems);
      paginationHtml = `
        <div class="pagination-bar">
          <div class="pagination-info">Menampilkan <strong>${startItem}–${endItem}</strong> dari <strong>${p.totalItems}</strong> data</div>
          <div class="pagination-controls">
            <button type="button" class="btn btn-outline btn-sm" data-page="${p.page - 1}" ${p.page <= 1 ? 'disabled' : ''}>
              ${AppIcons.get('chevronLeft', 15)} Sebelumnya
            </button>
            <span style="font-size:12.5px; font-weight:600; padding:0 8px;">Hal ${p.page} / ${Math.max(1, p.totalPages)}</span>
            <button type="button" class="btn btn-outline btn-sm" data-page="${p.page + 1}" ${p.page >= p.totalPages ? 'disabled' : ''}>
              Berikutnya ${AppIcons.get('chevronRight', 15)}
            </button>
          </div>
        </div>
      `;
    }

    return `
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr>${headersHtml}</tr></thead>
          <tbody>${bodyHtml}</tbody>
        </table>
      </div>
      <div class="mobile-cards-list">${mobileCardsHtml}</div>
      ${paginationHtml}
    `;
  }

  function bindPagination(container, onPageChange) {
    if (!container) return;
    container.querySelectorAll('[data-page]').forEach(btn => {
      btn.addEventListener('click', () => {
        const p = Number(btn.getAttribute('data-page'));
        if (p >= 1) onPageChange(p);
      });
    });
  }

  return {
    escapeHtml,
    formatDate,
    formatDateTime,
    formatTime,
    formatDuration,
    statusBadge,
    toast,
    openModal,
    closeModal,
    confirm,
    skeletonPage,
    emptyState,
    errorState,
    renderDataTable,
    bindPagination
  };
})();
