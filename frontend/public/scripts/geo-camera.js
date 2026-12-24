/**
 * Utilitas Geolokasi HTML5 & Kamera Depan + Kompresi Canvas (< 90 KB)
 */
window.GeoCamera = (function () {
  let activeStream = null;

  function calculateDistanceMeters(lat1, lon1, lat2, lon2) {
    const R = 6371000;
    const toRad = (deg) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Math.round(R * c);
  }

  function getCurrentLocation() {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error('Browser Anda tidak mendukung fitur Geolokasi GPS.'));
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          resolve({
            latitude: Number(pos.coords.latitude.toFixed(6)),
            longitude: Number(pos.coords.longitude.toFixed(6)),
            accuracyMeters: Math.round(pos.coords.accuracy || 0),
            timestamp: new Date().toISOString()
          });
        },
        (err) => {
          let msg = 'Gagal membaca lokasi GPS.';
          if (err.code === 1) msg = 'Izin akses lokasi ditolak. Aktifkan izin lokasi pada browser/perangkat Anda.';
          else if (err.code === 2) msg = 'Sinyal lokasi GPS tidak tersedia saat ini.';
          else if (err.code === 3) msg = 'Waktu pencarian sinyal GPS habis. Coba lagi di area terbuka.';
          reject(new Error(msg));
        },
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
      );
    });
  }

  async function startFrontCamera(videoEl) {
    stopCamera();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('Browser tidak mendukung akses kamera langsung (MediaDevices API).');
    }
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: 'user',
        width: { ideal: 720 },
        height: { ideal: 540 }
      },
      audio: false
    });
    activeStream = stream;
    videoEl.srcObject = stream;
    await videoEl.play();
    return stream;
  }

  function stopCamera() {
    if (activeStream) {
      activeStream.getTracks().forEach(t => t.stop());
      activeStream = null;
    }
  }

  function captureSelfieFromVideo(videoEl) {
    const canvas = document.createElement('canvas');
    const maxWidth = 640;
    const vw = videoEl.videoWidth || 640;
    const vh = videoEl.videoHeight || 480;
    const scale = Math.min(1, maxWidth / vw);
    canvas.width = Math.round(vw * scale);
    canvas.height = Math.round(vh * scale);
    const ctx = canvas.getContext('2d');
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.72);
  }

  function readFileAsDataUri(file, maxBytes) {
    return new Promise((resolve, reject) => {
      if (!file) {
        resolve(null);
        return;
      }
      if (maxBytes && file.size > maxBytes) {
        reject(new Error(`Ukuran berkas melebihi batas ${(maxBytes / 1024 / 1024).toFixed(1)} MB.`));
        return;
      }
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('Gagal membaca berkas lampiran.'));
      reader.readAsDataURL(file);
    });
  }

  return {
    calculateDistanceMeters,
    getCurrentLocation,
    startFrontCamera,
    stopCamera,
    captureSelfieFromVideo,
    readFileAsDataUri
  };
})();
