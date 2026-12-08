const ChartOverlay = {
  mapRef: null,
  overlays: [],
  pinsVisible: true,

  init(map) {
    this.mapRef = map;
    this.loadSavedOverlays();
  },

  createPin(latlng, label, bgColor, onDrag) {
    const icon = L.divIcon({
      className: '',
      html: `<div style="width:24px; height:24px; border-radius:50%; background:${bgColor}; color:#0d1117; font-weight:bold; font-size:11px; display:flex; align-items:center; justify-content:center; border:2px solid #ffffff; box-shadow:0 2px 6px rgba(0,0,0,0.85); cursor:move;">${label}</div>`,
      iconSize: new L.Point(24, 24),
      iconAnchor: new L.Point(12, 12)
    });
    const marker = L.marker(latlng, { icon, draggable: true }).addTo(this.mapRef);
    marker.on('drag', onDrag);
    marker.on('dragend', () => this.saveOverlays());
    return marker;
  },

  handleFileSelect(file) {
    if (!file) return;
    this.setStatus(`Loading "${file.name}"...`);

    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target.result;
      const b = this.mapRef.getBounds();
      const padLat = (b.getNorth() - b.getSouth()) * 0.18;
      const padLng = (b.getEast() - b.getWest()) * 0.18;

      const c1 = L.latLng(b.getNorth() - padLat, b.getWest() + padLng);
      const c2 = L.latLng(b.getSouth() + padLat, b.getEast() - padLng);

      this.addOverlayObject(Date.now(), file.name.slice(0, 18), dataUrl, c1, c2, true);
      this.setStatus('Drag GREEN (✥) to move whole chart; drag BLUE pins to resize.');
    };
    reader.readAsDataURL(file);
  },

  addOverlayObject(id, name, dataUrl, c1, c2, shouldSave = false) {
    const opacity = parseFloat(document.getElementById('ovl-opacity').value) || 0.75;
    const bounds = L.latLngBounds(c1, c2);

    const layer = L.imageOverlay(dataUrl, bounds, {
      opacity: opacity,
      interactive: false
    }).addTo(this.mapRef);

    const item = { id, name, dataUrl, layer, pin1: null, pin2: null, centerPin: null };

    const getCenter = (p1, p2) => L.latLng((p1.lat + p2.lat) / 2, (p1.lng + p2.lng) / 2);

    // Resize from corners
    const onCornerDrag = () => {
      const p1 = item.pin1.getLatLng();
      const p2 = item.pin2.getLatLng();
      item.layer.setBounds(L.latLngBounds(p1, p2));
      item.centerPin.setLatLng(getCenter(p1, p2));
    };

    // Move entire chart without changing its scale
    let lastCenter = getCenter(c1, c2);
    const onCenterDrag = (e) => {
      const newCenter = e.target.getLatLng();
      const dLat = newCenter.lat - lastCenter.lat;
      const dLng = newCenter.lng - lastCenter.lng;
      lastCenter = newCenter;

      const p1 = item.pin1.getLatLng();
      const p2 = item.pin2.getLatLng();
      const nextP1 = L.latLng(p1.lat + dLat, p1.lng + dLng);
      const nextP2 = L.latLng(p2.lat + dLat, p2.lng + dLng);

      item.pin1.setLatLng(nextP1);
      item.pin2.setLatLng(nextP2);
      item.layer.setBounds(L.latLngBounds(nextP1, nextP2));
    };

    const idx = this.overlays.length + 1;
    item.pin1 = this.createPin(c1, `${idx}A`, '#58a6ff', onCornerDrag);
    item.pin2 = this.createPin(c2, `${idx}B`, '#58a6ff', onCornerDrag);
    item.centerPin = this.createPin(lastCenter, '✥', '#3fb950', onCenterDrag);

    item.centerPin.on('dragstart', () => {
      lastCenter = item.centerPin.getLatLng();
    });

    if (!this.pinsVisible) {
      item.pin1.setOpacity(0);
      item.pin2.setOpacity(0);
      item.centerPin.setOpacity(0);
    }

    this.overlays.push(item);
    this.renderList();
    if (shouldSave) this.saveOverlays();
  },

  togglePins() {
    this.pinsVisible = !this.pinsVisible;
    this.overlays.forEach(item => {
      const op = this.pinsVisible ? 1 : 0;
      item.pin1.setOpacity(op);
      item.pin2.setOpacity(op);
      item.centerPin.setOpacity(op);
    });
    const btn = document.getElementById('btn-ovl-pins');
    if (btn) btn.innerText = this.pinsVisible ? 'Hide Pins' : 'Show Pins';
  },

  setOpacityAll(val) {
    const op = parseFloat(val);
    this.overlays.forEach(item => item.layer.setOpacity(op));
  },

  removeOne(id) {
    const idx = this.overlays.findIndex(o => o.id === id);
    if (idx === -1) return;
    const item = this.overlays[idx];
    this.mapRef.removeLayer(item.layer);
    this.mapRef.removeLayer(item.pin1);
    this.mapRef.removeLayer(item.pin2);
    this.mapRef.removeLayer(item.centerPin);
    this.overlays.splice(idx, 1);
    this.renderList();
    this.saveOverlays();
  },

  clearAll() {
    this.overlays.forEach(item => {
      this.mapRef.removeLayer(item.layer);
      this.mapRef.removeLayer(item.pin1);
      this.mapRef.removeLayer(item.pin2);
      this.mapRef.removeLayer(item.centerPin);
    });
    this.overlays = [];
    this.renderList();
    localStorage.removeItem('pilot_ppu_overlays');
    this.setStatus('All chart images removed.');
  },

  saveOverlays() {
    try {
      const payload = this.overlays.map(item => ({
        id: item.id,
        name: item.name,
        dataUrl: item.dataUrl,
        c1: item.pin1.getLatLng(),
        c2: item.pin2.getLatLng()
      }));
      localStorage.setItem('pilot_ppu_overlays', JSON.stringify(payload));
    } catch (e) {
      this.setStatus('Aligned! (Note: Large images may exceed auto-save quota)');
    }
  },

  loadSavedOverlays() {
    try {
      const raw = localStorage.getItem('pilot_ppu_overlays');
      if (!raw) return;
      const saved = JSON.parse(raw);
      saved.forEach(s => {
        this.addOverlayObject(s.id, s.name, s.dataUrl, L.latLng(s.c1.lat, s.c1.lng), L.latLng(s.c2.lat, s.c2.lng), false);
      });
      if (saved.length > 0) {
        this.setStatus(`Restored ${saved.length} saved chart overlay(s).`);
      }
    } catch (e) {}
  },

  renderList() {
    const listEl = document.getElementById('ovl-list');
    if (!listEl) return;
    if (this.overlays.length === 0) {
      listEl.innerHTML = '';
      return;
    }

    listEl.innerHTML = this.overlays.map((item, i) => `
      <div style="display:flex; justify-content:space-between; align-items:center; background:#161b22; border:1px solid #30363d; padding:3px 6px; border-radius:3px; margin-top:4px; font-size:10px;">
        <span>#${i + 1} ${item.name}</span>
        <button onclick="ChartOverlay.removeOne(${item.id})" style="background:none; border:none; color:#f85149; cursor:pointer; font-weight:bold;">✕</button>
      </div>
    `).join('');
  },

  setStatus(text) {
    const el = document.getElementById('ovl-status');
    if (el) el.innerText = text;
  }
};
