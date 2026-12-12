const AISTraffic = {
  mapRef: null,
  mode: 'office',
  socket: null,
  eventSource: null,
  pollTimer: null,
  reconnectTimer: null,
  staleTimer: null,
  manualDisconnect: false,
  lastBatchTs: 0,
  vesselMetaCache: {},
  nmeaFragments: {},
  vessels: {},

  STORAGE_FB_KEY: 'pilot_ppu_firebase_url',
  STORAGE_WIFI_KEY: 'pilot_ppu_wifi_ws',

  getShipStyle(code) {
    const t = Number(code) || 0;
    if (t >= 80 && t <= 89) return { color: '#f85149', label: 'Tanker' };
    if (t >= 70 && t <= 79) return { color: '#3fb950', label: 'Cargo' };
    if (t >= 60 && t <= 69) return { color: '#388bfd', label: 'Passenger / Ferry' };
    if (t >= 40 && t <= 49) return { color: '#e3b341', label: 'High-Speed Craft' };
    if (t === 30) return { color: '#db6d28', label: 'Fishing' };
    if (t === 36 || t === 37) return { color: '#bc8cff', label: 'Pleasure / Sailing' };
    if ((t >= 31 && t <= 35) || (t >= 50 && t <= 59)) return { color: '#56d4dd', label: 'Tug / Pilot / Special' };
    return { color: '#8b949e', label: 'Other / Unknown' };
  },

  init(map) {
    this.mapRef = map;
    map.on('zoomend', () => this.renderAll());

    const modeSelect = document.getElementById('ais-mode');
    const fbInput = document.getElementById('ais-fb-url');
    const wifiInput = document.getElementById('ais-manual-ip');

    if (modeSelect) {
      modeSelect.addEventListener('change', () => this.syncModeFields());
    }

    const savedFb = localStorage.getItem(this.STORAGE_FB_KEY) || '';
    const savedWifi = localStorage.getItem(this.STORAGE_WIFI_KEY) || '';
    if (fbInput && savedFb) fbInput.value = savedFb;
    if (wifiInput && savedWifi) wifiInput.value = savedWifi;

    this.syncModeFields();
    this.staleTimer = setInterval(() => this.pruneStaleVessels(), 30000);

    if (savedFb) {
      this.connect();
    } else {
      this.updateStatus('READY', '#8b949e', 'Enter Firebase URL & tap Connect');
    }
  },

  syncModeFields() {
    const modeSelect = document.getElementById('ais-mode');
    const netFields = document.getElementById('ais-net-fields');
    const wifiFields = document.getElementById('ais-wifi-fields');
    if (!modeSelect) return;

    const val = modeSelect.value;
    if (netFields) netFields.classList.toggle('hidden', val !== 'office');
    if (wifiFields) wifiFields.classList.toggle('hidden', val !== 'wifi');
  },

  stopActiveStreams() {
    this.manualDisconnect = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    if (this.eventSource) {
      this.eventSource.onopen = null;
      this.eventSource.onmessage = null;
      this.eventSource.onerror = null;
      this.eventSource.close();
      this.eventSource = null;
    }
    if (this.socket) {
      this.socket.onopen = null;
      this.socket.onmessage = null;
      this.socket.onerror = null;
      this.socket.onclose = null;
      this.socket.close();
      this.socket = null;
    }
  },

  clearAll() {
    Object.values(this.vessels).forEach(v => {
      this.removeVesselLayers(v);
    });
    this.vessels = {};
    this.nmeaFragments = {};
    this.lastBatchTs = 0;
    this.updateInfo();
  },

  processFirebasePayload(payload) {
    if (!payload || typeof payload !== 'object') return;
    // Firebase SSE wraps updates inside { path: "/", data: { ts, lines } }
    const batch = payload.data && typeof payload.data === 'object' ? payload.data : payload;
    if (!batch || !Array.isArray(batch.lines)) return;

    if (batch.ts && batch.ts === this.lastBatchTs) return;
    if (batch.ts) this.lastBatchTs = batch.ts;

    batch.lines.forEach(line => {
      const clean = String(line).trim();
      if (clean) this.parseNMEA(clean);
    });
  },

  connect(isReconnect = false) {
    const modeSelect = document.getElementById('ais-mode');
    const selectedMode = modeSelect ? modeSelect.value : 'office';

    this.stopActiveStreams();
    this.manualDisconnect = false;
    this.mode = selectedMode;

    if (!isReconnect) {
      this.clearAll();
    }

        if (selectedMode === 'office') {
      const fbInput = document.getElementById('ais-fb-url');
      let baseUrl = fbInput ? fbInput.value.trim() : '';
      if (!baseUrl) {
        this.updateStatus('NO URL', '#f85149', 'Paste your Firebase Realtime DB URL first');
        return;
      }

      if (!baseUrl.startsWith('http://') && !baseUrl.startsWith('https://')) {
        baseUrl = 'https://' + baseUrl;
      }
      baseUrl = baseUrl.replace(/\/+$/, '');
      localStorage.setItem(this.STORAGE_FB_KEY, baseUrl);

      const streamUrl = baseUrl.endsWith('/ais_live.json') ? baseUrl : `${baseUrl}/ais_live.json`;
      this.updateStatus(isReconnect ? 'RECONNECTING...' : 'CONNECTING...', '#58a6ff', 'Streaming Office Firebase AIS...');

      try {
        const es = new EventSource(streamUrl);
        this.eventSource = es;

        es.onopen = () => {
          if (this.eventSource !== es) return;
          const count = Object.keys(this.vessels).length;
          this.updateStatus('OFFICE LIVE', '#3fb950', `Firebase Live • Targets tracked: ${count}`);
        };

        const handleSsePacket = (event) => {
          if (this.eventSource !== es || !event.data || event.data === 'null') return;
          try {
            const parsed = JSON.parse(event.data);
            this.processFirebasePayload(parsed);
          } catch (err) {}
        };

        es.onmessage = handleSsePacket;
        es.addEventListener('put', handleSsePacket);
        es.addEventListener('patch', handleSsePacket);

        es.onerror = () => {
          if (this.manualDisconnect || this.mode !== 'office') return;
          this.updateStatus('RECONNECTING...', '#d29922', '4G/5G drop — reconnecting Firebase...');
        };
      } catch (e) {
        this.updateStatus('CONN ERROR', '#f85149', e.message);
      }
      return;
    }

    if (selectedMode === 'wifi') {
      const urlInput = document.getElementById('ais-manual-ip');
      const rawUrl = urlInput ? urlInput.value.trim() : '';
      if (!rawUrl) {
        this.updateStatus('NO WS URL', '#f85149', 'Enter local bridge URL (e.g. ws://127.0.0.1:8081)');
        return;
      }

      localStorage.setItem(this.STORAGE_WIFI_KEY, rawUrl);
      const wsUrl = rawUrl.startsWith('ws://') || rawUrl.startsWith('wss://') ? rawUrl : 'ws://' + rawUrl;
      this.updateStatus('CONNECTING...', '#58a6ff', 'Connecting to Pilot Plug / KSN55-C bridge...');

      try {
        const ws = new WebSocket(wsUrl);
        this.socket = ws;

        ws.onopen = () => {
          if (this.socket !== ws) return;
          this.updateStatus('PILOT PLUG LIVE', '#3fb950', 'Receiving NMEA over local Wi-Fi bridge');
        };

        ws.onmessage = (event) => {
          if (this.socket !== ws) return;
          const lines = String(event.data).split(/\r?\n/);
          lines.forEach(line => {
            const clean = line.trim();
            if (clean) this.parseNMEA(clean);
          });
        };

        ws.onerror = () => {
          if (this.socket !== ws) return;
          this.updateStatus('CONN ERROR', '#f85149', 'Check local TCP-to-WS bridge on tablet');
        };

        ws.onclose = () => {
          if (this.manualDisconnect || this.mode !== 'wifi') return;
          this.updateStatus('RECONNECTING...', '#d29922', 'Wi-Fi bridge dropped — retrying in 3s...');
          this.reconnectTimer = setTimeout(() => {
            if (!this.manualDisconnect && this.mode === 'wifi') {
              this.connect(true);
            }
          }, 3000);
        };
      } catch (e) {
        this.updateStatus('INVALID URL', '#f85149', e.message);
      }
    }
  },

  parseNMEA(sentence) {
    if (!sentence.startsWith('!AIVDM') && !sentence.startsWith('!AIVDO')) return;
    const isOwnShip = sentence.startsWith('!AIVDO');
    const parts = sentence.split(',');
    if (parts.length < 6) return;

    const totalFrags = parseInt(parts[1], 10) || 1;
    const fragNum = parseInt(parts[2], 10) || 1;
    const seqId = parts[3] || '0';
    let payload = parts[5];

    if (totalFrags > 1) {
      const key = `${parts[0]}_${seqId}`;
      if (fragNum === 1) {
        this.nmeaFragments[key] = { parts: [payload], ts: Date.now() };
        return;
      } else if (this.nmeaFragments[key]) {
        this.nmeaFragments[key].parts[fragNum - 1] = payload;
        if (fragNum < totalFrags) return;
        payload = this.nmeaFragments[key].parts.join('');
        delete this.nmeaFragments[key];
      } else {
        return;
      }
    }

    let bits = '';
    for (let i = 0; i < payload.length; i++) {
      let c = payload.charCodeAt(i) - 48;
      if (c > 40) c -= 8;
      bits += c.toString(2).padStart(6, '0');
    }

    const getUInt = (start, len) => parseInt(bits.slice(start, start + len), 2);
    const getInt = (start, len) => {
      let val = parseInt(bits.slice(start, start + len), 2);
      if (bits[start] === '1') val -= Math.pow(2, len);
      return val;
    };

    const msgType = getUInt(0, 6);
    const mmsi = String(getUInt(8, 30));

    // Position Reports (Class A: Types 1, 2, 3 | Class B: Type 18)
    if ((msgType >= 1 && msgType <= 3 && bits.length >= 168) || (msgType === 18 && bits.length >= 168)) {
      const isClassB = msgType === 18;
      const sog = getUInt(isClassB ? 46 : 50, 10) / 10;
      const lng = getInt(isClassB ? 57 : 61, 28) / 600000;
      const lat = getInt(isClassB ? 85 : 89, 27) / 600000;
      const cog = getUInt(isClassB ? 112 : 116, 12) / 10;
      let hdg = getUInt(isClassB ? 124 : 128, 9);
      if (hdg === 511) hdg = cog;

      if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat !== 0 || lng !== 0)) {
        if (isOwnShip && typeof OwnShip !== 'undefined') {
          OwnShip.lat = lat;
          OwnShip.lng = lng;
          OwnShip.sog = sog;
          OwnShip.cog = cog;
          OwnShip.hdg = hdg;
          OwnShip.renderGraphics();
        } else {
          const cachedMeta = this.vesselMetaCache[mmsi] || {};
          this.upsertVessel({
            ...cachedMeta,
            mmsi,
            lat,
            lng,
            spd: sog,
            hdg
          });
        }
      }
      return;
    }

    // Class A Static & Voyage Data (Type 5 — 2-part NMEA message)
    if (msgType === 5 && bits.length >= 424) {
      const chars = '@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_ !"#$%&\'()*+,-./0123456789:;<=>?';
      let name = '';
      for (let i = 112; i < 232; i += 6) {
        const idx = getUInt(i, 6);
        if (idx > 0 && idx < chars.length) name += chars[idx];
      }
      const cleanName = name.replace(/@+$/g, '').trim();
      const shipType = getUInt(232, 8);
      const dimA = getUInt(240, 9);
      const dimB = getUInt(249, 9);
      const dimC = getUInt(258, 6);
      const dimD = getUInt(264, 6);
      const lengthM = dimA + dimB;
      const beamM = dimC + dimD;

      const meta = {
        name: cleanName || ('MMSI ' + mmsi),
        shipType,
        lengthM: lengthM > 5 ? lengthM : 120,
        beamM: beamM > 2 ? beamM : 20
      };

      if (isOwnShip && typeof OwnShip !== 'undefined' && lengthM > 5) {
        OwnShip.lengthM = lengthM;
        OwnShip.beamM = beamM;
      } else {
        this.vesselMetaCache[mmsi] = meta;
        if (this.vessels[mmsi]) {
          this.upsertVessel({ mmsi, ...meta });
        }
      }
    }

      // Class B Static Data Report (Type 24 Part A = Name, Part B = Ship Type & Dimensions)
    if (msgType === 24 && bits.length >= 160) {
      const partNum = getUInt(38, 2);
      const chars = '@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_ !"#$%&\'()*+,-./0123456789:;<=>?';
      const existingMeta = this.vesselMetaCache[mmsi] || {};

      if (partNum === 0) {
        let name = '';
        for (let i = 40; i < 160; i += 6) {
          const idx = getUInt(i, 6);
          if (idx > 0 && idx < chars.length) name += chars[idx];
        }
        const cleanName = name.replace(/@+$/g, '').trim();
        if (cleanName) {
          const meta = { ...existingMeta, name: cleanName };
          this.vesselMetaCache[mmsi] = meta;
          if (this.vessels[mmsi]) this.upsertVessel({ mmsi, ...meta });
        }
      } else if (partNum === 1 && bits.length >= 168) {
        const shipType = getUInt(40, 8);
        const dimA = getUInt(132, 9);
        const dimB = getUInt(141, 9);
        const dimC = getUInt(150, 6);
        const dimD = getUInt(156, 6);
        const lengthM = dimA + dimB;
        const beamM = dimC + dimD;
        const meta = {
          ...existingMeta,
          shipType,
          lengthM: lengthM > 5 ? lengthM : (existingMeta.lengthM || 40),
          beamM: beamM > 2 ? beamM : (existingMeta.beamM || 10)
        };
        this.vesselMetaCache[mmsi] = meta;
        if (this.vessels[mmsi]) this.upsertVessel({ mmsi, ...meta });
      }
    }
  },


   upsertVessel(data) {
    const now = Date.now();
    const existing = this.vessels[data.mmsi];

    if (existing) {
      Object.assign(existing, data, { lastSeen: now });
      const style = this.getShipStyle(existing.shipType);
      const poly = document.getElementById(`ais-poly-${existing.mmsi}`);
      if (poly) poly.setAttribute('fill', style.color);
      this.updatePopup(existing);
      this.renderAll();
      return;
    }

    if (!data.lat || !data.lng) return;

    const meta = this.vesselMetaCache[data.mmsi] || {};
    const vessel = {
      mmsi: data.mmsi,
      name: data.name || meta.name || ('MMSI ' + data.mmsi),
      lat: data.lat,
      lng: data.lng,
      hdg: data.hdg || 0,
      spd: data.spd || 0,
      lengthM: data.lengthM || meta.lengthM || 150,
      beamM: data.beamM || meta.beamM || 24,
      shipType: data.shipType || meta.shipType || 0,
      lastSeen: now,
      marker: null,
      hullPolygon: null,
      vectorLine: null,
      nameLabel: null
    };

    const style = this.getShipStyle(vessel.shipType);

    const icon = L.divIcon({
      className: '',
      html: `<svg id="ais-svg-${vessel.mmsi}" width="24" height="24" viewBox="0 0 24 24" style="transform: rotate(${vessel.hdg}deg);">
               <polygon id="ais-poly-${vessel.mmsi}" points="12,2 20,20 12,16 4,20" fill="${style.color}" stroke="#0d1117" stroke-width="1.5"/>
             </svg>`,
      iconSize: new L.Point(24, 24),
      iconAnchor: new L.Point(12, 12)
    });

    vessel.marker = L.marker([vessel.lat, vessel.lng], { icon }).addTo(this.mapRef);

    vessel.hullPolygon = L.polygon([], {
      color: '#0d1117',
      weight: 1.5,
      fillColor: style.color,
      fillOpacity: 0.85
    }).addTo(this.mapRef);

    vessel.vectorLine = L.polyline([], {
      color: style.color,
      weight: 1.8,
      opacity: 0.85
    }).addTo(this.mapRef);

    const labelIcon = L.divIcon({
      className: '',
      html: `<div id="ais-lbl-${vessel.mmsi}" style="
        transform: translate(14px, -8px);
        color: #f0f6fc;
        text-shadow: -1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000, 0 1px 4px rgba(0,0,0,0.95);
        font-family: 'Consolas', monospace, sans-serif;
        font-size: 10px;
        font-weight: 700;
        white-space: nowrap;
        pointer-events: none;
      ">${vessel.name} (${Number(vessel.spd).toFixed(1)}kn)</div>`,
      iconSize: new L.Point(0, 0),
      iconAnchor: new L.Point(0, 0)
    });

    vessel.nameLabel = L.marker([vessel.lat, vessel.lng], {
      icon: labelIcon,
      interactive: false,
      zIndexOffset: 400
    }).addTo(this.mapRef);

    this.vessels[vessel.mmsi] = vessel;
    this.updatePopup(vessel);
    this.updateInfo();
    this.renderAll();
  },

  removeVesselLayers(v) {
    if (!this.mapRef || !v) return;
    if (v.marker) this.mapRef.removeLayer(v.marker);
    if (v.hullPolygon) this.mapRef.removeLayer(v.hullPolygon);
    if (v.vectorLine) this.mapRef.removeLayer(v.vectorLine);
    if (v.nameLabel) this.mapRef.removeLayer(v.nameLabel);
  },

  updatePopup(v) {
    const style = this.getShipStyle(v.shipType);
    const html = `
      <strong>${v.name}</strong><br>
      Type: <span style="color:${style.color}; font-weight:bold;">${style.label}</span><br>
      MMSI: ${v.mmsi}<br>
      Dim (L × W): ${v.lengthM}m × ${v.beamM}m<br>
      HDG: ${Math.round(v.hdg)}° | SOG: ${Number(v.spd).toFixed(1)} kn
    `;
    v.marker.bindPopup(html);
    v.hullPolygon.bindPopup(html);
  },

  pruneStaleVessels() {
    const cutoff = Date.now() - 10 * 60 * 1000;
    let removed = false;
    Object.entries(this.vessels).forEach(([mmsi, v]) => {
      if (v.lastSeen && v.lastSeen < cutoff) {
        this.removeVesselLayers(v);
        delete this.vessels[mmsi];
        removed = true;
      }
    });
    if (removed) this.updateInfo();
  },

  update() {
    // Live WebSocket feeds update automatically via onmessage
  },

  renderAll() {
    if (!this.mapRef) return;
    const zoom = this.mapRef.getZoom();
    const vecInput = document.getElementById('vec-mins');
    const mins = vecInput ? Math.min(60, Math.max(1, parseFloat(vecInput.value) || 6)) : 6;

    Object.values(this.vessels).forEach(t => {
      if (!t.lat || !t.lng) return;
      const style = this.getShipStyle(t.shipType);
      const sog = Number(t.spd) || 0;

      // 1. Icon vs True-Scale Hull (Zoom 15+)
      if (zoom >= 15) {
        t.marker.setOpacity(0);
        const hullCoords = OwnShip.computeHullCoords(t.lat, t.lng, t.hdg, t.lengthM, t.beamM);
        t.hullPolygon.setLatLngs(hullCoords);
        t.hullPolygon.setStyle({ opacity: 1, fillColor: style.color, fillOpacity: 0.85 });
      } else {
        t.marker.setLatLng([t.lat, t.lng]);
        t.marker.setOpacity(1);
        const svg = document.getElementById(`ais-svg-${t.mmsi}`);
        if (svg) svg.style.transform = `rotate(${t.hdg}deg)`;
        t.hullPolygon.setStyle({ opacity: 0, fillOpacity: 0 });
      }

      // 2. Speed / Heading Vector synced to Own-Ship Vector Minutes (Zoom 11+, SOG > 0.5 kn)
      if (t.vectorLine) {
        if (zoom >= 11 && sog > 0.5) {
          const rad = (t.hdg * Math.PI) / 180;
          const distM = sog * 1852 * (mins / 60);
          const endLat = t.lat + (distM * Math.cos(rad)) / 111132;
          const endLng = t.lng + (distM * Math.sin(rad)) / (111320 * Math.cos((t.lat * Math.PI) / 180));
          t.vectorLine.setLatLngs([[t.lat, t.lng], [endLat, endLng]]);
          t.vectorLine.setStyle({ color: style.color, opacity: 0.85 });
        } else {
          t.vectorLine.setLatLngs([]);
        }
      }

        // 3. Floating Name & Speed Label (Medium Zoom 13+ — Real Ship Names Only, Never Raw MMSI)
      if (t.nameLabel) {
        t.nameLabel.setLatLng([t.lat, t.lng]);
        const hasRealName = t.name && !String(t.name).startsWith('MMSI ');
        if (zoom >= 13 && hasRealName) {
          t.nameLabel.setOpacity(1);
          const lblEl = document.getElementById(`ais-lbl-${t.mmsi}`);
          if (lblEl) {
            const spdTag = sog > 0.2 ? ` (${sog.toFixed(1)}kn)` : '';
            lblEl.innerText = `${t.name}${spdTag}`;
          }
        } else {
          t.nameLabel.setOpacity(0);
        }
      }
   });
 }, 

  updateStatus(label, color, infoText) {
    const st = document.getElementById('ais-status');
    const info = document.getElementById('ais-info');
    if (st) {
      st.innerText = label;
      st.style.color = color;
    }
    if (info && infoText) {
      info.innerText = infoText;
    }
  },

  updateInfo() {
    const count = Object.keys(this.vessels).length;
    const info = document.getElementById('ais-info');
    if (info) {
      info.innerText = `Targets tracked: ${count}`;
    }
  }
};
