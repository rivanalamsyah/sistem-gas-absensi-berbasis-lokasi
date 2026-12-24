/**
 * Tampilan Autentikasi: Login, Ganti Kata Sandi & Logout
 */
window.ViewsAuth = (function () {
  function renderLogin() {
    const container = document.getElementById('auth-shell');
    if (!container) return;

    container.innerHTML = `
      <div class="auth-container">
        <div class="auth-brand-panel">
          <div class="auth-brand-content">
            <div class="row-gap" style="margin-bottom:28px;">
              <div style="width:44px;height:44px;border-radius:12px;background:rgba(255,255,255,0.16);display:flex;align-items:center;justify-content:center;border:1px solid rgba(255,255,255,0.25);">
                ${AppIcons.get('logo', 24)}
              </div>
              <div>
                <div style="font-size:17px;font-weight:800;letter-spacing:-0.01em;">Nusantara Presence</div>
                <div style="font-size:12px;color:rgba(255,255,255,0.75);">Enterprise Attendance Suite</div>
              </div>
            </div>
            <h1 style="font-size:26px;font-weight:800;line-height:1.25;letter-spacing:-0.02em;margin-bottom:14px;">
              Kelola Kehadiran Tim dengan Akurasi Lokasi &amp; Verifikasi Visual.
            </h1>
            <p style="font-size:13.5px;line-height:1.65;color:rgba(255,255,255,0.82);">
              Platform absensi terpadu berbasis geofencing GPS, swafoto terenkripsi, pengajuan izin digital, serta pelaporan otomatis untuk perusahaan skala 50–200 karyawan.
            </p>
          </div>

          <div class="auth-brand-content auth-brand-highlights" style="margin-top:32px;display:flex;flex-direction:column;gap:10px;">
            <div class="row-gap" style="font-size:12.5px;color:rgba(255,255,255,0.9);">
              ${AppIcons.get('mapPin', 16)} <span>Validasi radius kantor berbasis koordinat GPS real-time</span>
            </div>
            <div class="row-gap" style="font-size:12.5px;color:rgba(255,255,255,0.9);">
              ${AppIcons.get('camera', 16)} <span>Swafoto langsung kamera depan tersimpan aman di Google Drive</span>
            </div>
            <div class="row-gap" style="font-size:12.5px;color:rgba(255,255,255,0.9);">
              ${AppIcons.get('shield', 16)} <span>Otorisasi ketat peran Admin &amp; Karyawan disertai Audit Log</span>
            </div>
          </div>
        </div>

        <div class="auth-form-panel">
          <div style="margin-bottom:24px;">
            <span class="badge badge-blue" style="margin-bottom:10px;">Portal Kehadiran Karyawan</span>
            <h2 style="font-size:22px;font-weight:800;color:var(--color-navy);letter-spacing:-0.01em;">Masuk ke Akun Anda</h2>
            <p class="text-muted" style="margin-top:4px;">Gunakan email perusahaan dan kata sandi yang terdaftar.</p>
          </div>

          <div id="login-error-box" class="app-hidden" style="padding:11px 14px;border-radius:var(--radius-sm);background:var(--color-danger-bg);border:1px solid var(--color-danger-border);color:var(--color-danger);font-size:13px;font-weight:500;margin-bottom:16px;"></div>

          <form id="login-form" novalidate>
            <div class="form-group">
              <label class="form-label" for="login-username">Email Perusahaan <span class="form-required">*</span></label>
              <input type="email" id="login-username" class="form-control" placeholder="nama@perusahaan.co.id" autocomplete="username" required />
            </div>

            <div class="form-group">
              <label class="form-label" for="login-password">Kata Sandi <span class="form-required">*</span></label>
              <div class="input-icon-wrap">
                <input type="password" id="login-password" class="form-control has-right-btn" placeholder="Masukkan kata sandi" autocomplete="current-password" required />
                <button type="button" class="input-right-btn" id="toggle-pwd-btn" aria-label="Tampilkan atau sembunyikan kata sandi">
                  ${AppIcons.get('eye', 18)}
                </button>
              </div>
            </div>

            <button type="submit" class="btn btn-primary btn-lg btn-block mt-12" id="login-submit-btn">
              Masuk ke Sistem
            </button>
          </form>

          <div class="text-muted" style="margin-top:22px;font-size:12px;text-align:center;">
            Kendala akses atau lupa sandi? Hubungi Administrator HR perusahaan Anda.
          </div>
        </div>
      </div>
    `;

    const pwdInput = document.getElementById('login-password');
    const toggleBtn = document.getElementById('toggle-pwd-btn');
    toggleBtn.onclick = () => {
      const isPwd = pwdInput.type === 'password';
      pwdInput.type = isPwd ? 'text' : 'password';
      toggleBtn.innerHTML = AppIcons.get(isPwd ? 'eyeOff' : 'eye', 18);
    };

    const errBox = document.getElementById('login-error-box');
    const submitBtn = document.getElementById('login-submit-btn');

    async function doLogin(username, password) {
      errBox.classList.add('app-hidden');
      submitBtn.disabled = true;
      submitBtn.textContent = 'Memverifikasi...';
      try {
        const res = await ApiClient.call('auth.login', { username, password });
        if (!res.success) {
          errBox.textContent = (res.error && res.error.message) || 'Gagal masuk ke sistem.';
          errBox.classList.remove('app-hidden');
          return;
        }
        AppState.setToken(res.data.token);
        AppState.setSession(res.data.session);
        AppState.state.currentRoute = res.data.session.roleCode === 'ADMIN' ? 'admin-dashboard' : 'employee-dashboard';
        UI.toast(`Selamat datang kembali, ${res.data.session.fullName}.`, 'success', 'Login Berhasil');
        AppRouter.renderShell();
        if (res.data.session.mustChangePassword) {
          UI.toast('Demi keamanan, silakan perbarui kata sandi sementara Anda.', 'warning', 'Ganti Kata Sandi Diperlukan');
          openChangePasswordModal();
        }
      } catch (err) {
        errBox.textContent = err.message || 'Terjadi gangguan koneksi ke server.';
        errBox.classList.remove('app-hidden');
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Masuk ke Sistem';
      }
    }

    document.getElementById('login-form').onsubmit = (e) => {
      e.preventDefault();
      doLogin(document.getElementById('login-username').value, pwdInput.value);
    };
  }

  function openChangePasswordModal() {
    UI.openModal({
      size: 'sm',
      title: 'Ubah Kata Sandi',
      subtitle: 'Gunakan kombinasi minimal 8 karakter yang kuat.',
      bodyHtml: `
        <form id="change-pwd-form">
          <div class="form-group">
            <label class="form-label" for="cp-current">Kata Sandi Saat Ini <span class="form-required">*</span></label>
            <input type="password" id="cp-current" class="form-control" required />
          </div>
          <div class="form-group">
            <label class="form-label" for="cp-new">Kata Sandi Baru <span class="form-required">*</span></label>
            <input type="password" id="cp-new" class="form-control" minlength="8" required />
          </div>
          <div class="form-group">
            <label class="form-label" for="cp-confirm">Konfirmasi Kata Sandi Baru <span class="form-required">*</span></label>
            <input type="password" id="cp-confirm" class="form-control" minlength="8" required />
          </div>
        </form>
      `,
      footerHtml: `
        <button type="button" class="btn btn-outline" id="cp-cancel">Batal</button>
        <button type="button" class="btn btn-primary" id="cp-save">Simpan Sandi</button>
      `,
      onMount: (root, close) => {
        root.querySelector('#cp-cancel').onclick = close;
        root.querySelector('#cp-save').onclick = async () => {
          const cur = root.querySelector('#cp-current').value;
          const nw = root.querySelector('#cp-new').value;
          const cf = root.querySelector('#cp-confirm').value;
          if (!cur || nw.length < 8) {
            UI.toast('Kata sandi baru minimal 8 karakter.', 'warning');
            return;
          }
          if (nw !== cf) {
            UI.toast('Konfirmasi kata sandi baru tidak cocok.', 'error');
            return;
          }
          const res = await ApiClient.call('auth.changePassword', { currentPassword: cur, newPassword: nw });
          if (res.success) {
            UI.toast('Kata sandi berhasil diperbarui.', 'success');
            close();
          } else {
            UI.toast(res.error?.message || 'Gagal mengubah kata sandi.', 'error');
          }
        };
      }
    });
  }

  async function handleLogout() {
    const ok = await UI.confirm({
      title: 'Keluar dari Aplikasi',
      message: 'Sesi kerja Anda saat ini akan diakhiri. Lanjutkan keluar?',
      confirmText: 'Ya, Keluar',
      danger: true
    });
    if (!ok) return;
    await ApiClient.call('auth.logout');
    AppState.clearAuth();
    UI.toast('Anda telah keluar dari sistem.', 'info');
    AppRouter.renderShell();
  }

  return { renderLogin, openChangePasswordModal, handleLogout };
})();
