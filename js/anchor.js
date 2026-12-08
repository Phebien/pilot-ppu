const AnchorWatch = {
  panelOpen: false,
  active: false,
  pickingMode: false,
  anchorLatLng: null,
  swingCircle: null,
  anchorMarker: null,
  maxRadiusMeters: 0,
  mapRef: null,

  init(map) {
    this.mapRef = map;

    map.on('click', (e) => {
      if (!this.pickingMode) return;
      this.setAnchor(e.latlng.lat, e.latlng.lng);
      this.stopPicking();
    });
  },

  // Convert Decimal Degrees -> Degrees & Decimal Minutes
  toDDM(decimal, isLat) {
    const abs = Math.abs(decimal);
    const deg = Math.floor(abs);
    const min = (abs - deg) * 60;
    const dir = isLat ? (decimal >= 0 ? 'N' : 'S') : (decimal >= 0 ? 'E' : 'W');
    return { deg, min: min.toFixed(3), dir };
  },

  // Convert Degrees & Decimal Minutes -> Decimal Degrees
  fromDDM(deg, min, dir) {
    const d = Math.abs(parseFloat(deg)) || 0;
    const m = Math.abs(parseFloat(min)) || 0;
    if (m >= 60) return NaN;
    let dec = d + (m / 60);
    if (dir === 'S' || dir === 'W') dec = -dec;
    return dec;
  },

  updateInputsFromDecimal(lat, lng) {
    const latDDM = this.toDDM(lat, true);
    const lngDDM = this.toDDM(lng, false);

    document.getElementById('anc-lat-deg').value = String(latDDM.deg).padStart(2, '0');
    document.getElementById('anc-lat-min').value = latDDM.min;
    document.getElementById('anc-lat-dir').value = latDDM.dir;

    document.getElementById('anc-lng-deg').value = String(lngDDM.deg).padStart(3, '0');
    document.getElementById('anc-lng-min').value = lngDDM.min;
    document.getElementById('anc-lng-dir').value = lngDDM.dir;
  },

  readDecimalFromInputs() {
    const latDeg = document.getElementById('anc-lat-deg').value;
    const latMin = document.getElementById('anc-lat-min').value;
    const latDir = document.getElementById('anc-lat-dir').value;

    const lngDeg = document.getElementById('anc-lng-deg').value;
    const lngMin = document.getElementById('anc-lng-min').value;
    const lngDir = document.getElementById('anc-lng-dir').value;

    return {
      lat: this.fromDDM(latDeg, latMin, latDir),
      lng: this.fromDDM(lngDeg, lngMin, lngDir)
    };
  },

  togglePanel(shipLat, shipLng) {
    this.panelOpen = !this.panelOpen;
    const box = document.getElementById('anchor-box');
    const btn = document.getElementById('btn-anchor');

    if (this.panelOpen) {
      box.classList.remove('hidden');
      btn.classList.add('active');
      if (!this.active) {
        this.updateInputsFromDecimal(shipLat, shipLng);
      }
    } else {
      box.classList.add('hidden');
      btn.classList.remove('active');
      this.stopPicking();
    }
  },

  startPicking() {
    this.pickingMode = true;
    document.getElementById('btn-anc-pick').classList.add('active');
    document.getElementById('map').style.cursor = 'crosshair';
    document.getElementById('anchor-dist-info').innerText = 'Click anywhere on the chart to drop anchor...';
  },

  stopPicking() {
    this.pickingMode = false;
    document.getElementById('btn-anc-pick').classList.remove('active');
    document.getElementById('map').style.cursor = '';
  },

  setAnchor(lat, lng) {
    if (isNaN(lat) || isNaN(lng)) {
      alert('Invalid coordinates. Minutes must be between 0 and 59.999.');
      return;
    }

    const shackles = parseFloat(document.getElementById('anc-shackles').value) || 6;
    const loa = parseFloat(document.getElementById('anc-loa').value) || 280;
    const chainMeters = shackles * 27.5;
    this.maxRadiusMeters = Math.round(chainMeters + loa);

    this.active = true;
    this.anchorLatLng = L.latLng(lat, lng);
    this.updateInputsFromDecimal(lat, lng);

    if (this.swingCircle) this.mapRef.removeLayer(this.swingCircle);
    if (this.anchorMarker) this.mapRef.removeLayer(this.anchorMarker);

    const ancIcon = L.divIcon({
      className: '',
      html: `<div style="font-size:20px; line-height:24px; text-align:center; filter:drop-shadow(0 0 3px #000);">⚓</div>`,
      iconSize: new L.Point(24, 24),
      iconAnchor: new L.Point(12, 12)
    });

    this.anchorMarker = L.marker(this.anchorLatLng, { icon: ancIcon, draggable: true }).addTo(this.mapRef);
    this.anchorMarker.bindPopup('Anchor Position (Drag to adjust)');

    this.anchorMarker.on('drag', (e) => {
      const pos = e.target.getLatLng();
      this.anchorLatLng = pos;
      this.swingCircle.setLatLng(pos);
      this.updateInputsFromDecimal(pos.lat, pos.lng);
    });

    this.swingCircle = L.circle(this.anchorLatLng, {
      radius: this.maxRadiusMeters,
      color: '#3fb950',
      weight: 2,
      fillOpacity: 0.1
    }).addTo(this.mapRef);
  },

  clear() {
    this.active = false;
    this.stopPicking();
    if (this.swingCircle) this.mapRef.removeLayer(this.swingCircle);
    if (this.anchorMarker) this.mapRef.removeLayer(this.anchorMarker);
    this.swingCircle = null;
    this.anchorMarker = null;
    this.anchorLatLng = null;

    const statusEl = document.getElementById('anchor-status');
    statusEl.innerText = 'STANDBY';
    statusEl.style.color = '#8b949e';
    document.getElementById('anchor-dist-info').innerText = 'Anchor cleared.';
  },

  check(shipLat, shipLng) {
    if (!this.active || !this.anchorLatLng) return;

    const shipPos = L.latLng(shipLat, shipLng);
    const distMeters = Math.round(this.anchorLatLng.distanceTo(shipPos));
    const statusEl = document.getElementById('anchor-status');
    const infoEl = document.getElementById('anchor-dist-info');

    const y = Math.sin((shipLng - this.anchorLatLng.lng) * Math.PI / 180) * Math.cos(shipLat * Math.PI / 180);
    const x = Math.cos(this.anchorLatLng.lat * Math.PI / 180) * Math.sin(shipLat * Math.PI / 180) -
              Math.sin(this.anchorLatLng.lat * Math.PI / 180) * Math.cos(shipLat * Math.PI / 180) * Math.cos((shipLng - this.anchorLatLng.lng) * Math.PI / 180);
    const brng = Math.round(((Math.atan2(y, x) * 180 / Math.PI) + 360) % 360);

    if (distMeters > this.maxRadiusMeters) {
      this.swingCircle.setStyle({ color: '#f85149' });
      statusEl.style.color = '#f85149';
      statusEl.innerText = 'DRAGGING!';
      infoEl.style.color = '#f85149';
      infoEl.innerText = `Dist: ${distMeters}m / Max: ${this.maxRadiusMeters}m | Brg: ${brng}°`;
    } else {
      this.swingCircle.setStyle({ color: '#3fb950' });
      statusEl.style.color = '#3fb950';
      statusEl.innerText = 'SAFE';
      infoEl.style.color = '#e6edf3';
      infoEl.innerText = `Dist: ${distMeters}m / Max: ${this.maxRadiusMeters}m | Brg: ${brng}°`;
    }
  }
};
