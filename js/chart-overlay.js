const ChartOverlay = {
  map: null,
  overlays: [],
  dbName: 'PilotPPU_ChartsDB',
  storeName: 'overlays',

  init(map) {
    this.map = map;
    this.loadFromDB();
  },

  openDB() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) return reject('IndexedDB not supported');
      const req = indexedDB.open(this.dbName, 1);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(this.storeName)) {
          db.createObjectStore(this.storeName, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  },

  async saveAllToDB() {
    try {
      const db = await this.openDB();
      const tx = db.transaction(this.storeName, 'readwrite');
      const store = tx.objectStore(this.storeName);
      store.clear();
      this.overlays.forEach(ov => {
        store.put({
          id: ov.id,
          name: ov.name,
          dataUrl: ov.dataUrl,
          imgW: ov.imgW || 1000,
          imgH: ov.imgH || 1000,
          nw: { lat: ov.nw.lat, lng: ov.nw.lng },
          se: { lat: ov.se.lat, lng: ov.se.lng },
          pt1: ov.pt1,
          pt2: ov.pt2,
          opacity: ov.opacity,
          visible: ov.visible !== false
        });
      });
    } catch (e) {
      console.warn('IndexedDB save failed:', e);
    }
  },

  async loadFromDB() {
    try {
      const db = await this.openDB();
      const tx = db.transaction(this.storeName, 'readonly');
      const store = tx.objectStore(this.storeName);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = req.result || [];
        items.forEach(item => {
          this.addOverlayToMap(item, false);
        });
        this.renderList();
      };
    } catch (e) {
      console.warn('IndexedDB load failed:', e);
    }
  },

  // Accepts "3 02 42 N", "3°02'42\"N", "03 02.700 N", or decimal "3.045"
  parseCoord(str, isLat) {
    if (!str) return NaN;
    const clean = String(str).trim().toUpperCase();
    const hasNeg = clean.includes(isLat ? 'S' : 'W') || clean.startsWith('-');
    const nums = clean.match(/\d+(\.\d+)?/g);
    if (!nums || nums.length === 0) return NaN;

    const deg = parseFloat(nums[0]) || 0;
    const min = nums.length >= 2 ? (parseFloat(nums[1]) || 0) : 0;
    const sec = nums.length >= 3 ? (parseFloat(nums[2]) || 0) : 0;

    let dec = deg + (min / 60) + (sec / 3600);
    if (hasNeg) dec = -dec;
    return dec;
  },

  handleFileSelect(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target.result;
      const probe = new Image();
      probe.onload = () => {
        const imgW = probe.naturalWidth || 1000;
        const imgH = probe.naturalHeight || 1000;
        const b = this.map.getBounds();
        const item = {
          id: Date.now(),
          name: file.name,
          dataUrl,
          imgW,
          imgH,
          nw: { lat: b.getNorth(), lng: b.getWest() },
          se: { lat: b.getSouth(), lng: b.getEast() },
          pt1: { u: 0.30, v: 0.30, latStr: '', lngStr: '' },
          pt2: { u: 0.70, v: 0.70, latStr: '', lngStr: '' },
          opacity: (parseFloat(document.getElementById('ovl-opacity')?.value) || 75) / 100,
          visible: true
        };
        this.addOverlayToMap(item, true);
        this.renderList();
      };
      probe.src = dataUrl;
    };
    reader.readAsDataURL(file);
  },

  addOverlayToMap(item, saveNow = false) {
    const bounds = L.latLngBounds(L.latLng(item.nw.lat, item.nw.lng), L.latLng(item.se.lat, item.se.lng));
    const imgLayer = L.imageOverlay(item.dataUrl, bounds, {
      opacity: item.visible ? item.opacity : 0,
      interactive: false
    }).addTo(this.map);

    const ovObj = Object.assign({}, item, { imgLayer, activePick: 1 });
    this.overlays.push(ovObj);
    if (saveNow) this.saveAllToDB();
  },

  // Equal-Scale Mercator Lock: Uses 1 unified true map scale so image NEVER shrinks or stretches
  calibrateFromImage(id) {
    const ov = this.overlays.find(o => o.id === id);
    if (!ov) return;

    const lat1 = this.parseCoord(ov.pt1.latStr, true);
    const lng1 = this.parseCoord(ov.pt1.lngStr, false);
    const lat2 = this.parseCoord(ov.pt2.latStr, true);
    const lng2 = this.parseCoord(ov.pt2.lngStr, false);

    if (isNaN(lat1) || isNaN(lng1) || isNaN(lat2) || isNaN(lng2)) {
      const st = document.getElementById('ovl-status');
      if (st) st.innerText = 'Enter valid Lat/Lon for Point 1 and Point 2 (e.g. 3 02 42 N).';
      return;
    }

    const imgW = ov.imgW || 1000;
    const imgH = ov.imgH || 1000;

    // Pixel coordinates of the 2 clicked landmarks inside the image
    const x1 = ov.pt1.u * imgW;
    const y1 = ov.pt1.v * imgH;
    const x2 = ov.pt2.u * imgW;
    const y2 = ov.pt2.v * imgH;
    const pixDist = Math.hypot(x2 - x1, y2 - y1);

    if (pixDist < 10) {
      const st = document.getElementById('ovl-status');
      if (st) st.innerText = 'Click two separated landmarks on the preview image first.';
      return;
    }

    // Mercator projection units (equal horizontal & vertical scale at mid-latitude)
    const toMercY = (latDeg) => {
      const rad = (latDeg * Math.PI) / 180;
      return (180 / Math.PI) * Math.log(Math.tan(Math.PI / 4 + rad / 2));
    };
    const fromMercY = (mercY) => {
      const rad = (mercY * Math.PI) / 180;
      return (180 / Math.PI) * (2 * Math.atan(Math.exp(rad)) - Math.PI / 2);
    };

    const mY1 = toMercY(lat1);
    const mY2 = toMercY(lat2);
    const geoMercDist = Math.hypot(lng2 - lng1, mY2 - mY1);

    if (geoMercDist < 0.0001) {
      const st = document.getElementById('ovl-status');
      if (st) st.innerText = 'Point 1 and Point 2 coordinates cannot be identical.';
      return;
    }

    // Single unified Mercator degrees-per-pixel scale (locks aspect ratio 100%)
    const degPerPx = geoMercDist / pixDist;

    const nwLng = lng1 - x1 * degPerPx;
    const seLng = nwLng + imgW * degPerPx;
    const nwMercY = mY1 + y1 * degPerPx;
    const seMercY = nwMercY - imgH * degPerPx;

    const nwLat = fromMercY(nwMercY);
    const seLat = fromMercY(seMercY);

    ov.nw = { lat: nwLat, lng: nwLng };
    ov.se = { lat: seLat, lng: seLng };

    const newBounds = L.latLngBounds(L.latLng(nwLat, nwLng), L.latLng(seLat, seLng));
    ov.imgLayer.setBounds(newBounds);
    this.map.fitBounds(newBounds, { padding: new L.Point(20, 20) });

    this.saveAllToDB();
    const st = document.getElementById('ovl-status');
    if (st) st.innerText = `Locked "${ov.name}" at 100% true Mercator scale & saved offline!`;
  },
  toggleVisibility(id) {
    const ov = this.overlays.find(o => o.id === id);
    if (!ov) return;
    ov.visible = !ov.visible;
    ov.imgLayer.setOpacity(ov.visible ? ov.opacity : 0);
    this.renderList();
    this.saveAllToDB();
  },

  removeOne(id) {
    const idx = this.overlays.findIndex(o => o.id === id);
    if (idx === -1) return;
    this.map.removeLayer(this.overlays[idx].imgLayer);
    this.overlays.splice(idx, 1);
    this.renderList();
    this.saveAllToDB();
  },

  setOpacityAll(op) {
    this.overlays.forEach(ov => {
      ov.opacity = op;
      if (ov.visible) ov.imgLayer.setOpacity(op);
    });
    this.saveAllToDB();
  },

  togglePins() {
    const st = document.getElementById('ovl-status');
    if (st) st.innerText = 'Equal-Scale Mercator Lock active: click 2 landmarks on image preview & enter coords.';
  },

  clearAll() {
    this.overlays.forEach(ov => this.map.removeLayer(ov.imgLayer));
    this.overlays = [];
    this.renderList();
    this.saveAllToDB();
  },

  renderList() {
    const listEl = document.getElementById('ovl-list');
    if (!listEl) return;
    listEl.innerHTML = '';

    this.overlays.forEach(ov => {
      const card = document.createElement('div');
      card.style.cssText = 'margin-top:6px; padding:6px; background:#161b22; border:1px solid #30363d; border-radius:6px; font-size:10px;';

      // Header
      const header = document.createElement('div');
      header.style.cssText = 'display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;';
      const title = document.createElement('span');
      title.style.cssText = 'color:#58a6ff; font-weight:700; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; max-width:130px;';
      title.textContent = ov.name;

      const btnWrap = document.createElement('div');
      btnWrap.style.cssText = 'display:flex; gap:3px;';
      const eyeBtn = document.createElement('button');
      eyeBtn.className = 'mini-btn';
      eyeBtn.style.cssText = 'padding:1px 5px; font-size:9px;';
      eyeBtn.textContent = ov.visible ? '👁️' : '🚫';
      eyeBtn.onclick = () => this.toggleVisibility(ov.id);

      const delBtn = document.createElement('button');
      delBtn.className = 'mini-btn danger';
      delBtn.style.cssText = 'padding:1px 5px; font-size:9px;';
      delBtn.textContent = '✕';
      delBtn.onclick = () => this.removeOne(ov.id);
      btnWrap.append(eyeBtn, delBtn);
      header.append(title, btnWrap);

      // Pin Selector Toggle (Pick Pin 1 vs Pin 2 on preview)
      const pickBar = document.createElement('div');
      pickBar.style.cssText = 'display:flex; gap:4px; margin-bottom:4px;';
      const p1Btn = document.createElement('button');
      p1Btn.className = 'mini-btn' + (ov.activePick === 1 ? ' active' : '');
      p1Btn.style.cssText = 'flex:1; padding:2px; font-size:9px; color:#3fb950;';
      p1Btn.textContent = '● Set Pin 1';
      p1Btn.onclick = () => { ov.activePick = 1; this.renderList(); };

      const p2Btn = document.createElement('button');
      p2Btn.className = 'mini-btn' + (ov.activePick === 2 ? ' active' : '');
      p2Btn.style.cssText = 'flex:1; padding:2px; font-size:9px; color:#58a6ff;';
      p2Btn.textContent = '● Set Pin 2';
      p2Btn.onclick = () => { ov.activePick = 2; this.renderList(); };
      pickBar.append(p1Btn, p2Btn);

      // Interactive Image Preview
      const prevWrap = document.createElement('div');
      prevWrap.style.cssText = 'position:relative; width:100%; margin-bottom:5px; border:1px solid #30363d; border-radius:4px; overflow:hidden; cursor:crosshair;';
      const img = document.createElement('img');
      img.src = ov.dataUrl;
      img.style.cssText = 'display:block; width:100%; height:auto;';

      const dot1 = document.createElement('div');
      dot1.style.cssText = `position:absolute; left:${ov.pt1.u * 100}%; top:${ov.pt1.v * 100}%; width:12px; height:12px; margin:-6px 0 0 -6px; border-radius:50%; background:#3fb950; border:2px solid #fff; pointer-events:none; box-shadow:0 0 4px #000;`;
      const dot2 = document.createElement('div');
      dot2.style.cssText = `position:absolute; left:${ov.pt2.u * 100}%; top:${ov.pt2.v * 100}%; width:12px; height:12px; margin:-6px 0 0 -6px; border-radius:50%; background:#58a6ff; border:2px solid #fff; pointer-events:none; box-shadow:0 0 4px #000;`;

      prevWrap.onclick = (e) => {
        const rect = prevWrap.getBoundingClientRect();
        const u = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
        const v = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
        if (ov.activePick === 2) {
          ov.pt2.u = u;
          ov.pt2.v = v;
          ov.activePick = 1;
        } else {
          ov.pt1.u = u;
          ov.pt1.v = v;
          ov.activePick = 2;
        }
        this.renderList();
      };

      prevWrap.append(img, dot1, dot2);

      // Coordinate Inputs for Pin 1 & Pin 2
      const grid = document.createElement('div');
      grid.style.cssText = 'display:grid; grid-template-columns:1fr 1fr; gap:3px; margin-bottom:5px;';

      const makeInput = (placeholder, val, onChange) => {
        const inp = document.createElement('input');
        inp.type = 'text';
        inp.placeholder = placeholder;
        inp.value = val || '';
        inp.style.cssText = 'width:100%; background:#0d1117; border:1px solid #30363d; color:#e6edf3; padding:2px 4px; border-radius:3px; font-size:9px; font-family:monospace;';
        inp.oninput = (e) => onChange(e.target.value);
        return inp;
      };

      const p1Lat = makeInput('P1 Lat (3 02 42 N)', ov.pt1.latStr, v => { ov.pt1.latStr = v; });
      const p1Lng = makeInput('P1 Lon (101 20 13 E)', ov.pt1.lngStr, v => { ov.pt1.lngStr = v; });
      const p2Lat = makeInput('P2 Lat (3 00 37 N)', ov.pt2.latStr, v => { ov.pt2.latStr = v; });
      const p2Lng = makeInput('P2 Lon (101 23 04 E)', ov.pt2.lngStr, v => { ov.pt2.lngStr = v; });
      grid.append(p1Lat, p1Lng, p2Lat, p2Lng);

      // Lock Button
      const lockBtn = document.createElement('button');
      lockBtn.className = 'mini-btn primary';
      lockBtn.style.cssText = 'width:100%; padding:4px; font-size:10px; font-weight:700;';
      lockBtn.textContent = '📍 Lock Chart to Map (True Scale)';
      lockBtn.onclick = () => this.calibrateFromImage(ov.id);

      card.append(header, pickBar, prevWrap, grid, lockBtn);
      listEl.appendChild(card);
    });
  }
};
