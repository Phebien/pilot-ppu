const RoutePlanner = {
  mapRef: null,
  drawingMode: false,
  waypoints: [],
  wpMarkers: [],
  legLabels: [],
  centerLine: null,
  portLine: null,
  stbdLine: null,
  corridorPoly: null,
  portMarginM: 100,
  stbdMarginM: 100,

  STORAGE_ACTIVE_KEY: 'pilot_ppu_route',
  STORAGE_LIBRARY_KEY: 'pilot_ppu_saved_routes',

  init(map) {
    this.mapRef = map;

    map.on('click', (e) => {
      if (!this.drawingMode) return;
      this.addWaypoint(e.latlng.lat, e.latlng.lng);
    });

    ['rt-port-m', 'rt-stbd-m'].forEach(id => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener('change', () => {
          this.redraw();
          this.saveRoute();
        });
      }
    });

    this.injectSavedRoutesUI();
    this.loadSavedRoute();
    this.renderSavedRoutesList();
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

  createWpIcon(index) {
    return L.divIcon({
      className: '',
      html: `<div title="Drag to move • Right-click to delete W${index + 1}" style="width:24px; height:24px; border-radius:50%; background:#d29922; color:#0d1117; font-weight:800; font-size:10px; display:flex; align-items:center; justify-content:center; border:2px solid #ffffff; box-shadow:0 2px 6px rgba(0,0,0,0.85); cursor:move;">W${index + 1}</div>`,
      iconSize: new L.Point(24, 24),
      iconAnchor: new L.Point(12, 12)
    });
  },

  addWaypoint(lat, lng, skipSave = false) {
    const latlng = L.latLng(lat, lng);
    const idx = this.waypoints.length;
    this.waypoints.push(latlng);

    const marker = L.marker(latlng, {
      icon: this.createWpIcon(idx),
      draggable: true
    }).addTo(this.mapRef);

    marker.on('drag', (e) => {
      const currentIdx = this.wpMarkers.indexOf(marker);
      if (currentIdx !== -1) {
        this.waypoints[currentIdx] = e.target.getLatLng();
        this.redraw();
      }
    });

    marker.on('dragend', () => this.saveRoute());

    marker.on('contextmenu', (e) => {
      L.DomEvent.stopPropagation(e);
      const currentIdx = this.wpMarkers.indexOf(marker);
      if (currentIdx !== -1) this.deleteWaypoint(currentIdx);
    });

    this.wpMarkers.push(marker);
    this.redraw();
    if (!skipSave) this.saveRoute();
  },

  deleteWaypoint(index) {
    if (index < 0 || index >= this.waypoints.length) return;
    this.mapRef.removeLayer(this.wpMarkers[index]);
    this.wpMarkers.splice(index, 1);
    this.waypoints.splice(index, 1);
    this.wpMarkers.forEach((m, i) => m.setIcon(this.createWpIcon(i)));
    this.redraw();
    this.saveRoute();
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

  formatCourse(deg) {
    return deg.toFixed(1).padStart(5, '0') + '°';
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
      weight: 3,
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

    for (let i = 0; i < this.waypoints.length - 1; i++) {
      const p1 = this.waypoints[i];
      const p2 = this.waypoints[i + 1];
      const brg = this.getBearing(p1, p2);
      const distNM = (p1.distanceTo(p2) / 1852).toFixed(2);
      const midLat = (p1.lat + p2.lat) / 2;
      const midLng = (p1.lng + p2.lng) / 2;

      let rot = brg - 90;
      let arrow = '➔';
      if (rot > 90) {
        rot -= 180;
        arrow = '⬅';
      } else if (rot < -90) {
        rot += 180;
        arrow = '⬅';
      }

      const labelIcon = L.divIcon({
        className: '',
        html: `<div style="transform:translate(-50%,-50%) rotate(${rot.toFixed(1)}deg) translateY(-22px); color:#ffd700; text-shadow:-1px -1px 0 #000,1px -1px 0 #000,-1px 1px 0 #000,1px 1px 0 #000,0 2px 4px rgba(0,0,0,0.95); font-family:Consolas,monospace,sans-serif; font-size:12px; font-weight:800; white-space:nowrap; pointer-events:none; letter-spacing:0.4px;">${arrow} ${this.formatCourse(brg)} (${distNM} NM)</div>`,
        iconSize: new L.Point(0, 0),
        iconAnchor: new L.Point(0, 0)
      });

      const lblMarker = L.marker([midLat, midLng], {
        icon: labelIcon,
        interactive: false,
        zIndexOffset: 500
      }).addTo(this.mapRef);

      this.legLabels.push(lblMarker);
    }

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
    const brgToWp = this.formatCourse(this.getBearing(shipPos, nextWp));
    const side = signedXte < 0 ? 'PORT' : 'STBD';
    const absM = Math.round(minAbsXte);
    const limitM = signedXte < 0 ? this.portMarginM : this.stbdMarginM;

    if (absM > limitM) {
      infoEl.style.color = '#f85149';
      infoEl.innerText = `OUTSIDE MARGIN! XTE: ${absM}m ${side} (Max ${limitM}m) | WP${activeLegIdx + 2}: ${dtgNM} NM (${brgToWp})`;
    } else {
      infoEl.style.color = '#3fb950';
      infoEl.innerText = `IN SAFE ZONE | XTE: ${absM}m ${side} | WP${activeLegIdx + 2}: ${dtgNM} NM (${brgToWp})`;
    }
  },

  updateLegList() {
    const listEl = document.getElementById('rt-legs');
    if (!listEl) return;

    if (this.waypoints.length === 0) {
      listEl.innerHTML = '';
      return;
    }

    let html = '';
    for (let i = 0; i < this.waypoints.length - 1; i++) {
      const distNM = (this.waypoints[i].distanceTo(this.waypoints[i + 1]) / 1852).toFixed(2);
      const brg = this.formatCourse(this.getBearing(this.waypoints[i], this.waypoints[i + 1]));
      html += `<div style="font-size:11px; color:#ffd700; font-weight:600; margin-top:2px;">Leg ${i + 1} (W${i + 1}→W${i + 2}): CTS ${brg} / ${distNM} NM</div>`;
    }

    html += '<div style="display:flex; flex-wrap:wrap; gap:4px; margin-top:5px;">';
    this.waypoints.forEach((_, idx) => {
      html += `<span style="background:#21262d; border:1px solid #30363d; color:#c9d1d9; font-size:10px; padding:1px 5px; border-radius:4px; display:inline-flex; align-items:center; gap:4px;">W${idx + 1}<button type="button" onclick="RoutePlanner.deleteWaypoint(${idx})" title="Delete W${idx + 1}" style="background:none; border:none; color:#f85149; font-weight:bold; cursor:pointer; padding:0; font-size:11px; line-height:1;">×</button></span>`;
    });
    html += '</div>';

    listEl.innerHTML = html;
  },

  clearPolylines() {
    if (this.centerLine) { this.mapRef.removeLayer(this.centerLine); this.centerLine = null; }
    if (this.portLine) { this.mapRef.removeLayer(this.portLine); this.portLine = null; }
    if (this.stbdLine) { this.mapRef.removeLayer(this.stbdLine); this.stbdLine = null; }
    if (this.corridorPoly) { this.mapRef.removeLayer(this.corridorPoly); this.corridorPoly = null; }
    this.legLabels.forEach(lbl => this.mapRef.removeLayer(lbl));
    this.legLabels = [];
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
    localStorage.removeItem(this.STORAGE_ACTIVE_KEY);
  },

  saveRoute() {
    const data = {
      portM: this.portMarginM,
      stbdM: this.stbdMarginM,
      wps: this.waypoints.map(w => ({ lat: w.lat, lng: w.lng }))
    };
    localStorage.setItem(this.STORAGE_ACTIVE_KEY, JSON.stringify(data));
  },

  loadSavedRoute() {
    try {
      const raw = localStorage.getItem(this.STORAGE_ACTIVE_KEY);
      if (!raw) return;
      this.applyRouteData(JSON.parse(raw), false);
    } catch (e) {}
  },

  applyRouteData(data, zoomToRoute = true) {
    if (this.drawingMode) this.toggleDrawing();
    this.clearPolylines();
    this.wpMarkers.forEach(m => this.mapRef.removeLayer(m));
    this.wpMarkers = [];
    this.waypoints = [];

    if (document.getElementById('rt-port-m')) document.getElementById('rt-port-m').value = data.portM || 100;
    if (document.getElementById('rt-stbd-m')) document.getElementById('rt-stbd-m').value = data.stbdM || 100;

    (data.wps || []).forEach(w => this.addWaypoint(w.lat, w.lng, true));
    this.saveRoute();

    if (zoomToRoute && this.waypoints.length > 0) {
      const bounds = L.latLngBounds(this.waypoints);
      this.mapRef.fitBounds(bounds, { padding: new L.Point(40, 40), maxZoom: 15 });
    }
  },

  getSavedLibrary() {
    try {
      return JSON.parse(localStorage.getItem(this.STORAGE_LIBRARY_KEY) || '[]');
    } catch (e) {
      return [];
    }
  },

  saveNamedRoute() {
    if (this.waypoints.length < 2) {
      alert('Plot at least 2 waypoints before saving a route.');
      return;
    }
    const nameInput = document.getElementById('rt-save-name');
    const name = (nameInput?.value || '').trim() || `Route ${this.getSavedLibrary().length + 1}`;

    const library = this.getSavedLibrary();
    const newEntry = {
      id: Date.now().toString(),
      name,
      portM: this.portMarginM,
      stbdM: this.stbdMarginM,
      wps: this.waypoints.map(w => ({ lat: w.lat, lng: w.lng }))
    };

    const existingIdx = library.findIndex(r => r.name.toLowerCase() === name.toLowerCase());
    if (existingIdx !== -1) {
      library[existingIdx] = newEntry;
    } else {
      library.unshift(newEntry);
    }

    localStorage.setItem(this.STORAGE_LIBRARY_KEY, JSON.stringify(library));
    if (nameInput) nameInput.value = '';
    this.renderSavedRoutesList();
  },

  loadNamedRoute(id) {
    const found = this.getSavedLibrary().find(r => r.id === id);
    if (found) this.applyRouteData(found, true);
  },

  deleteNamedRoute(id) {
    const library = this.getSavedLibrary().filter(r => r.id !== id);
    localStorage.setItem(this.STORAGE_LIBRARY_KEY, JSON.stringify(library));
    this.renderSavedRoutesList();
  },

  injectSavedRoutesUI() {
    const legsEl = document.getElementById('rt-legs');
    if (!legsEl || document.getElementById('rt-saved-box')) return;

    const box = document.createElement('div');
    box.id = 'rt-saved-box';
    box.style.cssText = 'margin-top:8px; border-top:1px solid #30363d; padding-top:6px;';
    box.innerHTML = `
      <div style="display:flex; gap:4px; align-items:center;">
        <input id="rt-save-name" type="text" placeholder="Route name (e.g. N. Channel)" style="flex:1; background:#0d1117; color:#c9d1d9; border:1px solid #30363d; border-radius:4px; padding:3px 6px; font-size:11px;" />
        <button type="button" onclick="RoutePlanner.saveNamedRoute()" style="background:#238636; color:#ffffff; border:none; border-radius:4px; padding:3px 8px; font-size:11px; font-weight:600; cursor:pointer; white-space:nowrap;">Save Route</button>
      </div>
      <div id="rt-saved-list" style="margin-top:5px; max-height:110px; overflow-y:auto;"></div>
    `;
    legsEl.insertAdjacentElement('afterend', box);
  },

  renderSavedRoutesList() {
    const listEl = document.getElementById('rt-saved-list');
    if (!listEl) return;

    const library = this.getSavedLibrary();
    if (library.length === 0) {
      listEl.innerHTML = '<div style="font-size:10px; color:#8b949e;">No saved routes yet.</div>';
      return;
    }

    listEl.innerHTML = library.map(rt => `
      <div style="display:flex; align-items:center; justify-content:space-between; background:#161b22; border:1px solid #30363d; border-radius:4px; padding:3px 6px; margin-top:3px; gap:4px;">
        <button type="button" onclick="RoutePlanner.loadNamedRoute('${rt.id}')" style="flex:1; text-align:left; background:none; border:none; color:#58a6ff; font-size:11px; font-weight:600; cursor:pointer; padding:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="Load ${rt.name}">
          ${rt.name} <span style="color:#8b949e; font-weight:normal;">(${rt.wps.length} WPs)</span>
        </button>
        <button type="button" onclick="RoutePlanner.deleteNamedRoute('${rt.id}')" style="background:none; border:none; color:#f85149; font-size:11px; font-weight:bold; cursor:pointer; padding:0 3px;" title="Delete saved route">🗑️</button>
      </div>
    `).join('');
  }
};
