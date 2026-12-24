/**
 * MapVisualizer — Visualisasi Lokasi Geofencing Kantor & Titik Absensi
 * Menggunakan Leaflet (OpenStreetMap) bila tersedia, dengan fallback SVG Radar Geometris otomatis.
 */
window.MapVisualizer = (function () {
  const instances = new Map();

  function renderFallbackSvg(container, opts) {
    const w = 360;
    const h = 190;
    const cx = w / 2;
    const cy = h / 2;
    const radiusPx = 56;
    const radMeters = Math.max(10, Number(opts.radiusMeters || 100));
    let userDot = '';

    if (typeof opts.userLat === 'number' && typeof opts.userLng === 'number') {
      const dLatM = (opts.userLat - opts.officeLat) * 111320;
      const dLngM = (opts.userLng - opts.officeLng) * 111320 * Math.cos((opts.officeLat * Math.PI) / 180);
      const distM = Math.sqrt(dLatM * dLatM + dLngM * dLngM);
      const scale = radiusPx / radMeters;
      const maxDraw = 82;
      const rawX = dLngM * scale;
      const rawY = -dLatM * scale;
      const mag = Math.sqrt(rawX * rawX + rawY * rawY);
      const clampedScale = mag > maxDraw ? maxDraw / mag : 1;
      const ux = cx + rawX * clampedScale;
      const uy = cy + rawY * clampedScale;
      const isInside = distM <= radMeters;
      const dotColor = isInside ? '#059669' : '#DC2626';
      userDot = `
        <line x1="${cx}" y1="${cy}" x2="${ux}" y2="${uy}" stroke="${dotColor}" stroke-width="1.5" stroke-dasharray="3 3" />
        <circle cx="${ux}" cy="${uy}" r="7" fill="${dotColor}" stroke="#FFFFFF" stroke-width="2" />
        <text x="${ux}" y="${uy - 11}" text-anchor="middle" font-size="10" font-weight="bold" fill="${dotColor}">Lokasi (${Math.round(distM)}m)</text>
      `;
    }

    container.innerHTML = `
      <svg viewBox="0 0 ${w} ${h}" style="width:100%;height:190px;background:#F8FAFC;border:1px solid var(--color-border);border-radius:10px;display:block;">
        <circle cx="${cx}" cy="${cy}" r="${radiusPx}" fill="rgba(29, 78, 216, 0.10)" stroke="#1D4ED8" stroke-width="1.5" stroke-dasharray="4 3" />
        <circle cx="${cx}" cy="${cy}" r="6" fill="#1D4ED8" stroke="#FFFFFF" stroke-width="2" />
        <text x="${cx}" y="${cy + 18}" text-anchor="middle" font-size="10" font-weight="bold" fill="#1E3A8A">${UI.escapeHtml(opts.officeName || 'Kantor')} (${radMeters}m)</text>
        ${userDot}
      </svg>
    `;
  }

  function render(containerId, opts) {
    const container = document.getElementById(containerId);
    if (!container) return;

    const prev = instances.get(containerId);
    if (prev) {
      try { prev.remove(); } catch (_) {}
      instances.delete(containerId);
    }

    if (!window.L || typeof window.L.map !== 'function') {
      renderFallbackSvg(container, opts);
      return;
    }

    try {
      container.innerHTML = '';
      container.style.height = opts.height || '210px';
      container.style.borderRadius = '10px';
      container.style.border = '1px solid var(--color-border)';
      container.style.overflow = 'hidden';

      const oLat = Number(opts.officeLat);
      const oLng = Number(opts.officeLng);
      const map = window.L.map(container, { zoomControl: true, attributionControl: false }).setView([oLat, oLng], 16);
      window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(map);

      const circle = window.L.circle([oLat, oLng], {
        color: '#1D4ED8',
        fillColor: '#2563EB',
        fillOpacity: 0.14,
        radius: Number(opts.radiusMeters || 100)
      }).addTo(map);

      window.L.circleMarker([oLat, oLng], {
        radius: 7,
        color: '#FFFFFF',
        weight: 2,
        fillColor: '#1D4ED8',
        fillOpacity: 1
      }).bindPopup(`<strong>${UI.escapeHtml(opts.officeName || 'Kantor')}</strong><br/>Radius: ${opts.radiusMeters}m`).addTo(map);

      if (typeof opts.userLat === 'number' && typeof opts.userLng === 'number') {
        const dist = GeoCamera.calculateDistanceMeters(opts.userLat, opts.userLng, oLat, oLng);
        const inside = dist <= Number(opts.radiusMeters || 100);
        const pin = window.L.circleMarker([opts.userLat, opts.userLng], {
          radius: 7,
          color: '#FFFFFF',
          weight: 2,
          fillColor: inside ? '#059669' : '#DC2626',
          fillOpacity: 1
        }).bindPopup(`<strong>Lokasi Absensi</strong><br/>Jarak: ${dist}m`).addTo(map);
        const group = window.L.featureGroup([circle, pin]);
        map.fitBounds(group.getBounds().pad(0.25));
      }

      instances.set(containerId, map);
      setTimeout(() => { try { map.invalidateSize(); } catch (_) {} }, 120);
    } catch (_) {
      renderFallbackSvg(container, opts);
    }
  }

  return { render };
})();
