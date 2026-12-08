const AISTraffic = {
  mapRef: null,
  mode: 'sim',
  socket: null,
  vessels: {}, // Keyed by MMSI

  simDefaults: [
    { name: "MV KLANG EXPRESS", mmsi: "533120491", lat: 2.996, lng: 101.362, hdg: 235, spd: 13.5, lengthM: 294, beamM: 32 },
    { name: "MT SELANGOR STAR", mmsi: "533008112", lat: 2.975, lng: 101.335, hdg: 50, spd: 9.8, lengthM: 183, beamM: 32 },
    { name: "PILOT BOAT PK-04", mmsi: "533991004", lat: 2.988, lng: 101.352, hdg: 300, spd: 16.0, lengthM: 22, beamM: 6 }
  ],

  init(map) {
    this.mapRef = map;
    this.loadSimulator();
    map.on('zoomend', () => this.renderAll());
  },

  loadSimulator() {
    this.clearAll();
    this.mode = 'sim';
    this.simDefaults.forEach(t => this.upsertVessel({ ...t }));
    this.updateStatus('SIMULATOR', '#d29922', 'Targets active: 3 (Simulated)');
  },

  clearAll() {
    Object.values(this.vessels).forEach(v => {
      if (v.marker) this.mapRef.removeLayer(v.marker);
      if (v.hullPolygon) this.mapRef.removeLayer(v.hullPolygon);
    });
    this.vessels = {};
    this.updateInfo();
  },

  connect() {
    const selectedMode = document.getElementById('ais-mode').value;
    if (this.socket) {
      this.socket.close();
      this.socket = null;
    }

    if (selectedMode === 'sim') {
      this.loadSimulator();
      return;
    }

    this.clearAll();
    this.mode = selectedMode;

    if (selectedMode === 'wifi') {
      const url = document.getElementById('ais-ws-url').value.trim();
      this.updateStatus('CONNECTING...', '#58a6ff', 'Connecting to Pilot Plug / Wi-Fi...');
      try {
        this.socket = new WebSocket(url);
        this.socket.onopen = () => {
          this.updateStatus('PILOT PLUG LIVE', '#3fb950', 'Receiving NMEA over Wi-Fi');
        };
        this.socket.onmessage = (event) => {
          const lines = String(event.data).split(/\r?\n/);
          lines.forEach(line => this.parseNMEA(line.trim()));
        };
        this.socket.onerror = () => {
          this.updateStatus('CONN ERROR', '#f85149', 'Check Wi-Fi / Pilot Plug WebSocket bridge');
        };
      } catch (e) {
        this.updateStatus('INVALID URL', '#f85149', e.message);
      }
    }

    if (selectedMode === 'internet') {
      const apiKey = document.getElementById('ais-api-key').value.trim();
      if (!apiKey) {
        alert('Please paste your free AISStream.io API key first.');
        return;
      }
      this.updateStatus('CONNECTING...', '#58a6ff', 'Connecting to Internet AIS...');
      const host = 'stream.' + 'aisstream.io';
      this.socket = new WebSocket('wss://' + host + '/v0/stream');

      this.socket.onopen = () => {
        this.updateStatus('INTERNET LIVE', '#3fb950', 'Streaming Strait of Malacca AIS');
        // Subscribe to bounding box around Port Klang & Strait of Malacca
        const subMsg = {
          APIKey: apiKey,
          BoundingBoxes: [[[2.5, 100.8], [3.5, 101.8]]]
        };
        this.socket.send(JSON.stringify(subMsg));
      };

      this.socket.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.MessageType === 'PositionReport' && msg.Message && msg.Message.PositionReport) {
            const p = msg.Message.PositionReport;
            const meta = msg.MetaData || {};
            this.upsertVessel({
              mmsi: String(p.UserID),
              name: (meta.ShipName || 'MMSI ' + p.UserID).trim(),
              lat: p.Latitude,
              lng: p.Longitude,
              hdg: p.TrueHeading === 511 ? p.Cog : p.TrueHeading,
              spd: p.Sog || 0
            });
          } else if (msg.MessageType === 'ShipStaticData' && msg.Message && msg.Message.ShipStaticData) {
            const s = msg.Message.ShipStaticData;
            const dim = s.Dimension || {};
            const lengthM = (dim.A || 0) + (dim.B || 0);
            const beamM = (dim.C || 0) + (dim.D || 0);
            this.upsertVessel({
              mmsi: String(s.UserID),
              name: (s.Name || '').trim(),
              lengthM: lengthM > 5 ? lengthM : 120,
              beamM: beamM > 2 ? beamM : 20
            });
          }
        } catch (err) {
          // Ignore non-JSON frames
        }
      };

      this.socket.onerror = () => {
        this.updateStatus('NET ERROR', '#f85149', 'Internet AIS connection failed');
      };
    }
  },

  // Decode standard NMEA !AIVDM / !AIVDO sentences from Pilot Plug / Wi-Fi
  parseNMEA(sentence) {
    if (!sentence.startsWith('!AIVDM') && !sentence.startsWith('!AIVDO')) return;
    const isOwnShip = sentence.startsWith('!AIVDO');
    const parts = sentence.split(',');
    if (parts.length < 6) return;

    const payload = parts[5];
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

    // Class A Position Report (Types 1, 2, 3)
    if (msgType >= 1 && msgType <= 3 && bits.length >= 168) {
      const sog = getUInt(50, 10) / 10;
      const lng = getInt(61, 28) / 600000;
      const lat = getInt(89, 27) / 600000;
      const cog = getUInt(116, 12) / 10;
      let hdg = getUInt(128, 9);
      if (hdg === 511) hdg = cog;

      if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
        if (isOwnShip) {
          OwnShip.lat = lat;
          OwnShip.lng = lng;
          OwnShip.sog = sog;
          OwnShip.cog = cog;
          OwnShip.hdg = hdg;
          OwnShip.renderGraphics();
        } else {
          this.upsertVessel({ mmsi, lat, lng, spd: sog, hdg });
        }
      }
    }

    // Static & Voyage Data (Type 5: Name & L x W dimensions)
    if (msgType === 5 && bits.length >= 424) {
      const chars = '@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_ !"#$%&\'()*+,-./0123456789:;<=>?';
      let name = '';
      for (let i = 112; i < 232; i += 6) {
        const idx = getUInt(i, 6);
        if (idx > 0 && idx < chars.length) name += chars[idx];
      }
      const dimA = getUInt(240, 9);
      const dimB = getUInt(249, 9);
      const dimC = getUInt(258, 6);
      const dimD = getUInt(264, 6);
      const lengthM = dimA + dimB;
      const beamM = dimC + dimD;

      if (isOwnShip && lengthM > 5) {
        OwnShip.lengthM = lengthM;
        OwnShip.beamM = beamM;
      } else {
        this.upsertVessel({
          mmsi,
          name: name.trim(),
          lengthM: lengthM > 5 ? lengthM : 120,
          beamM: beamM > 2 ? beamM : 20
        });
      }
    }
  },

  upsertVessel(data) {
    const existing = this.vessels[data.mmsi];
    if (existing) {
      Object.assign(existing, data);
      this.updatePopup(existing);
      this.renderAll();
      return;
    }

    const vessel = {
      mmsi: data.mmsi,
      name: data.name || ('MMSI ' + data.mmsi),
      lat: data.lat || 0,
      lng: data.lng || 0,
      hdg: data.hdg || 0,
      spd: data.spd || 0,
      lengthM: data.lengthM || 150,
      beamM: data.beamM || 24,
      marker: null,
      hullPolygon: null
    };

    const icon = L.divIcon({
      className: '',
      html: `<svg id="ais-svg-${vessel.mmsi}" width="24" height="24" viewBox="0 0 24 24" style="transform: rotate(${vessel.hdg}deg);">
               <polygon points="12,2 20,20 12,16 4,20" fill="#3fb950" stroke="#0d1117" stroke-width="1.5"/>
             </svg>`,
      iconSize: new L.Point(24, 24),
      iconAnchor: new L.Point(12, 12)
    });

    vessel.marker = L.marker([vessel.lat, vessel.lng], { icon }).addTo(this.mapRef);
    vessel.hullPolygon = L.polygon([], {
      color: '#0d1117',
      weight: 1.5,
      fillColor: '#3fb950',
      fillOpacity: 0.85
    }).addTo(this.mapRef);

    this.vessels[vessel.mmsi] = vessel;
    this.updatePopup(vessel);
    this.updateInfo();
    this.renderAll();
  },

  updatePopup(v) {
    const html = `
      <strong>${v.name}</strong><br>
      MMSI: ${v.mmsi}<br>
      Dim (L × W): ${v.lengthM}m × ${v.beamM}m<br>
      HDG: ${Math.round(v.hdg)}° | SOG: ${Number(v.spd).toFixed(1)} kn
    `;
    v.marker.bindPopup(html);
    v.hullPolygon.bindPopup(html);
  },

  update() {
    if (this.mode !== 'sim') return;
    Object.values(this.vessels).forEach(t => {
      const rad = (t.hdg * Math.PI) / 180;
      const distDeg = t.spd * 0.0000045;
      t.lat += Math.cos(rad) * distDeg;
      t.lng += Math.sin(rad) * distDeg;
      this.updatePopup(t);
    });
    this.renderAll();
  },

  renderAll() {
    if (!this.mapRef) return;
    const zoom = this.mapRef.getZoom();

    Object.values(this.vessels).forEach(t => {
      if (!t.lat || !t.lng) return;
      if (zoom >= 15) {
        t.marker.setOpacity(0);
        const hullCoords = OwnShip.computeHullCoords(t.lat, t.lng, t.hdg, t.lengthM, t.beamM);
        t.hullPolygon.setLatLngs(hullCoords);
        t.hullPolygon.setStyle({ opacity: 1, fillOpacity: 0.85 });
      } else {
        t.marker.setLatLng([t.lat, t.lng]);
        t.marker.setOpacity(1);
        const svg = document.getElementById(`ais-svg-${t.mmsi}`);
        if (svg) svg.style.transform = `rotate(${t.hdg}deg)`;
        t.hullPolygon.setStyle({ opacity: 0, fillOpacity: 0 });
      }
    });
  },

  updateStatus(label, color, infoText) {
    const st = document.getElementById('ais-status');
    st.innerText = label;
    st.style.color = color;
    document.getElementById('ais-info').innerText = infoText;
  },

  updateInfo() {
    const count = Object.keys(this.vessels).length;
    document.getElementById('ais-info').innerText = `Targets tracked: ${count}`;
  }
};
