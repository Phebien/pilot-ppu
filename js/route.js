const RoutePlanner = {
  mapRef: null,
  drawingMode: false,
  waypoints: [],
  wpMarkers: [],
  centerLine: null,
  portLine: null,
  stbdLine: null,
  corridorPoly: null,
  portMarginM: 100,
  stbdMarginM: 100,

  init(map) {
    this.mapRef = map;

    map.on('click', (e) => {
      if (!this.drawingMode) return;
      this.addWaypoint(e.latlng.lat, e.latlng.lng);
    });

    this.loadSavedRoute();
  },

  toggleDrawing() {
    this.drawingMode = !this.drawingMode;
    const btn = document.getElementById('btn-rt-draw');
    if (btn) {
      btn.classList.toggle('active', this.drawingMode);
      btn.innerText = this.drawingMode ? 'Stop Tapping' : 'Tap on Chart';
    }
    document.getElementById('map').style.cursor = this.drawingMode ? 'crosshair' : '';
  },

  addWaypointFromInputs() {
    const latDeg = Math.abs(parseFloat(document.getElementById('rt-lat-deg').value)) || 0;
    const latMin = Math.abs(parseFloat(document.getElementById('rt-lat-min').value));
    const latDir = document.getElementById('rt-lat-dir').value;

    const lngDeg = Math.abs(parseFloat(document.getElementById('rt-lng-deg').value)) || 0;
    const lngMin = Math.abs(parseFloat(document.getElementById('rt-lng-min').value));
    const lngDir = document.getElementById('rt-lng-dir').value;

    if (isNaN(latMin) || isNaN(lngMin) || latMin >= 60 || lngMin >= 60) {
      alert('Please enter valid Minutes (0 to 59.999) for Latitude and Longitude.');
      return;
    }

    let lat = latDeg + (latMin / 60);
    if (latDir === 'S') lat = -lat;

    let lng = lngDeg + (lngMin / 60);
    if (lngDir === 'W') lng = -lng;

    this.addWaypoint(lat, lng);
    this.mapRef.panTo([lat, lng]);

    document.getElementById('rt-lat-min').value = '';
    document.getElementById('rt-lng-min').value = '';
  },

  addWaypoint(lat, lng, skipSave = false) {
    const latlng = L.latLng(lat, lng);
    const idx = this.waypoints.length;
    this.waypoints.push(latlng);

    const icon = L.divIcon({
      className: '',
      html: `<div style="width:22px; height:22px; border-radius:50%; background:#d29922; color:#0d1117; font-weight:bold; font-size:10px; display:flex; align-items:center; justify-content:center; border:2px solid #ffffff; box-shadow:0 2px 5px rgba(0,0,0,0.8); cursor:move;">W${idx + 1}</div>`,
      iconSize: new L.Point(22, 22),
      iconAnchor: new L.Point(11, 11)
    });

    const marker = L.marker(latlng, { icon, draggable: true }).addTo(this.mapRef);
    marker.on('drag', (e) => {
      this.waypoints[idx] = e.target.getLatLng();
      this.redraw();
    });
    marker.on('dragend', () => this.saveRoute());

    this.wpMarkers.push(marker);
    this.redraw();
    if (!skipSave) this.saveRoute();
  },

  offsetPoint(latlng, bearingDeg, offsetMeters) {
    const rad = (bearingDeg * Math.PI) / 180;
    const dLat = (offsetMeters * Math.cos(rad)) / 111132;
    const dLng = (offsetMeters * Math.sin(rad)) / (111320 * Math.cos((latlng.lat * Math.PI) / 180));
    return L.latLng(latlng.lat + dLat, latlng.lng + dLng);
  },

  getBearing(p1, p2) {
    const lat1 = (p1.lat * Math.PI) / 180;
    const lat2 = (p2.lat * Math.PI) / 180;
    const dLng = ((p2.lng - p1.lng) * Math.PI) / 180;
    const y = Math.sin(dLng) * Math.cos(lat2);
    const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
    return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  },

  redraw() {
    this.clearPolylines();
    this.portMarginM = parseFloat(document.getElementById('rt-port-m')?.value) || 100;
    this.stbdMarginM = parseFloat(document.getElementById('rt-stbd-m')?.value) || 100;

    if (this.waypoints.length < 2) {
      this.updateLegList();
      return;
    }

    this.centerLine = L.polyline(this.waypoints, {
      color: '#d29922',
      weight: 2.5,
      dashArray: '8, 6'
    }).addTo(this.mapRef);

    const portPts = [];
    const stbdPts = [];

    for (let i = 0; i < this.waypoints.length; i++) {
      let brg;
      if (i === 0) {
        brg = this.getBearing(this.waypoints[0], this.waypoints[1]);
      } else if (i === this.waypoints.length - 1) {
        brg = this.getBearing(this.waypoints[i - 1], this.waypoints[i]);
      } else {
        const b1 = this.getBearing(this.waypoints[i - 1], this.waypoints[i]);
        const b2 = this.getBearing(this.waypoints[i], this.waypoints[i + 1]);
        const x = Math.cos((b1 * Math.PI) / 180) + Math.cos((b2 * Math.PI) / 180);
        const y = Math.sin((b1 * Math.PI) / 180) + Math.sin((b2 * Math.PI) / 180);
        brg = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
      }

      portPts.push(this.offsetPoint(this.waypoints[i], (brg - 90 + 360) % 360, this.portMarginM));
      stbdPts.push(this.offsetPoint(this.waypoints[i], (brg + 90) % 360, this.stbdMarginM));
    }

    this.portLine = L.polyline(portPts, { color: '#f85149', weight: 2 }).addTo(this.mapRef);
    this.stbdLine = L.polyline(stbdPts, { color: '#3fb950', weight: 2 }).addTo(this.mapRef);

    const polyCoords = [...portPts, ...[...stbdPts].reverse()];
    this.corridorPoly = L.polygon(polyCoords, {
      color: 'transparent',
      fillColor: '#58a6ff',
      fillOpacity: 0.12,
      interactive: false
    }).addTo(this.mapRef);

    this.updateLegList();
  },

  checkShip(shipLat, shipLng) {
    const infoEl = document.getElementById('rt-xte-info');
    if (!infoEl) return;

    if (this.waypoints.length < 2) {
      infoEl.innerText = 'Enter Deg/Min or tap "Tap on Chart" to plot waypoints.';
      infoEl.style.color = '#8b949e';
      return;
    }

    const shipPos = L.latLng(shipLat, shipLng);
    let minAbsXte = Infinity;
    let signedXte = 0;
    let activeLegIdx = 0;

    for (let i = 0; i < this.waypoints.length - 1; i++) {
      const a = this.waypoints[i];
      const b = this.waypoints[i + 1];
      const legBrg = this.getBearing(a, b);
      const shipBrg = this.getBearing(a, shipPos);
      const distA = a.distanceTo(shipPos);

      let angleDiff = ((shipBrg - legBrg + 540) % 360) - 180;
      const radDiff = (angleDiff * Math.PI) / 180;
      const xte = distA * Math.sin(radDiff);

      if (Math.abs(xte) < minAbsXte) {
        minAbsXte = Math.abs(xte);
        signedXte = xte;
        activeLegIdx = i;
      }
    }

    const nextWp = this.waypoints[activeLegIdx + 1];
    const dtgNM = (shipPos.distanceTo(nextWp) / 1852).toFixed(2);
    const brgToWp = Math.round(this.getBearing(shipPos, nextWp));
    const side = signedXte < 0 ? 'PORT' : 'STBD';
    const absM = Math.round(minAbsXte);
    const limitM = signedXte < 0 ? this.portMarginM : this.stbdMarginM;

    if (absM > limitM) {
      infoEl.style.color = '#f85149';
      infoEl.innerText = `OUTSIDE MARGIN! XTE: ${absM}m ${side} (Max ${limitM}m) | WP${activeLegIdx + 2}: ${dtgNM} NM (${brgToWp}°)`;
    } else {
      infoEl.style.color = '#3fb950';
      infoEl.innerText = `IN SAFE ZONE | XTE: ${absM}m ${side} | WP${activeLegIdx + 2}: ${dtgNM} NM (${brgToWp}°)`;
    }
  },

  updateLegList() {
    const listEl = document.getElementById('rt-legs');
    if (!listEl) return;
    if (this.waypoints.length < 2) {
      listEl.innerHTML = '';
      return;
    }

    let html = '';
    for (let i = 0; i < this.waypoints.length - 1; i++) {
      const distNM = (this.waypoints[i].distanceTo(this.waypoints[i + 1]) / 1852).toFixed(2);
      const brg = Math.round(this.getBearing(this.waypoints[i], this.waypoints[i + 1]));
      html += `<div style="font-size:10px; color:#c9d1d9; margin-top:2px;">Leg ${i + 1} (W${i + 1}→W${i + 2}): ${brg}° / ${distNM} NM</div>`;
    }
    listEl.innerHTML = html;
  },

  clearPolylines() {
    if (this.centerLine) { this.mapRef.removeLayer(this.centerLine); this.centerLine = null; }
    if (this.portLine) { this.mapRef.removeLayer(this.portLine); this.portLine = null; }
    if (this.stbdLine) { this.mapRef.removeLayer(this.stbdLine); this.stbdLine = null; }
    if (this.corridorPoly) { this.mapRef.removeLayer(this.corridorPoly); this.corridorPoly = null; }
  },

    reverseRoute() {
    if (this.waypoints.length < 2) return;
    const reversedCoords = [...this.waypoints].reverse().map(w => ({ lat: w.lat, lng: w.lng }));
    this.clearPolylines();
    this.wpMarkers.forEach(m => this.mapRef.removeLayer(m));
    this.wpMarkers = [];
    this.waypoints = [];
    reversedCoords.forEach(w => this.addWaypoint(w.lat, w.lng, true));
    this.saveRoute();
  },

  clearAll() {
    if (this.drawingMode) this.toggleDrawing();
    this.clearPolylines();
    this.wpMarkers.forEach(m => this.mapRef.removeLayer(m));
    this.wpMarkers = [];
    this.waypoints = [];
    this.updateLegList();
    localStorage.removeItem('pilot_ppu_route');
  },

  saveRoute() {
    const data = {
      portM: this.portMarginM,
      stbdM: this.stbdMarginM,
      wps: this.waypoints.map(w => ({ lat: w.lat, lng: w.lng }))
    };
    localStorage.setItem('pilot_ppu_route', JSON.stringify(data));
  },

  loadSavedRoute() {
    try {
      const raw = localStorage.getItem('pilot_ppu_route');
      if (!raw) return;
      const data = JSON.parse(raw);
      if (document.getElementById('rt-port-m')) document.getElementById('rt-port-m').value = data.portM || 100;
      if (document.getElementById('rt-stbd-m')) document.getElementById('rt-stbd-m').value = data.stbdM || 100;
      (data.wps || []).forEach(w => this.addWaypoint(w.lat, w.lng, true));
    } catch (e) {}
  }
};
