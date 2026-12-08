const OwnShip = {
  lat: PPU_CONFIG.startLat,
  lng: PPU_CONFIG.startLng,
  hdg: 55.0,
  cog: 55.0,
  sog: 12.0,
  rot: 0.0,
  lengthM: PPU_CONFIG.shipLengthMeters,
  beamM: PPU_CONFIG.shipBeamMeters,
  gpsFromBowM: 230,
  gpsFromPortM: 20,
  liveMode: false,
  firstFixDone: false,
  watchId: null,
  mapRef: null,
  marker: null,
  hullPolygon: null,
  headingLine: null,
  accuracyCircle: null,
  vectorMins: 6,
  predictionOn: false,
  ghostHulls: new Array(),

  init(map) {
    this.mapRef = map;

    const icon = L.divIcon({
      className: '',
      html: `<svg id="own-ship-svg" width="36" height="36" viewBox="0 0 40 40" style="transform: rotate(${this.hdg}deg);">
               <polygon points="20,2 28,14 28,36 12,36 12,14" fill="#d29922" stroke="#ffffff" stroke-width="1.5"/>
             </svg>`,
      iconSize: new L.Point(36, 36),
      iconAnchor: new L.Point(18, 18)
    });

    this.marker = L.marker([this.lat, this.lng], { icon }).addTo(map);
    this.hullPolygon = L.polygon([], {
      color: '#ffffff',
      weight: 1.5,
      fillColor: '#d29922',
      fillOpacity: 0.85
    }).addTo(map);

    this.headingLine = L.polyline([], { color: '#f85149', weight: 2, dashArray: '5, 5' }).addTo(map);
    this.accuracyCircle = L.circle([this.lat, this.lng], {
      radius: 0, color: '#58a6ff', weight: 1, fillOpacity: 0.1
    }).addTo(map);

    map.on('zoomend', () => this.renderGraphics());
    this.renderGraphics();
  },

  computeHullCoords(lat, lng, hdgDeg, lengthM, beamM, gpsFromBowM = lengthM / 2, gpsFromPortM = beamM / 2) {
    const rad = (hdgDeg * Math.PI) / 180;
    const sinH = Math.sin(rad);
    const cosH = Math.cos(rad);
    const metersPerDegLat = 111132;
    const metersPerDegLng = 111320 * Math.cos((lat * Math.PI) / 180);

    const distBow = gpsFromBowM;
    const distStern = lengthM - gpsFromBowM;
    const distPort = gpsFromPortM;
    const distStbd = beamM - gpsFromPortM;
    const shoulderY = distBow - Math.min(beamM * 0.9, lengthM * 0.22);

    const localPts = [
      [0, distBow],
      [distStbd, shoulderY],
      [distStbd, -distStern],
      [-distPort, -distStern],
      [-distPort, shoulderY]
    ];

    return localPts.map(([x, y]) => {
      const northM = y * cosH - x * sinH;
      const eastM = y * sinH + x * cosH;
      return [
        lat + northM / metersPerDegLat,
        lng + eastM / metersPerDegLng
      ];
    });
  },

  toggleLiveGPS(map) {
    this.liveMode = !this.liveMode;
    this.firstFixDone = false;
    const btn = document.getElementById('btn-gps');
    const sourceLabel = document.getElementById('gps-source');
    const simControls = document.getElementById('sim-controls');

    if (this.liveMode) {
      if (!('geolocation' in navigator)) {
        alert('GPS is not supported by this browser.');
        this.liveMode = false;
        return;
      }

      btn.classList.add('active');
      sourceLabel.innerText = 'WAIT...';
      sourceLabel.style.color = '#58a6ff';
      if (simControls) simControls.style.display = 'none';

      this.watchId = navigator.geolocation.watchPosition(
        (pos) => {
          this.lat = pos.coords.latitude;
          this.lng = pos.coords.longitude;

          const rawSpeed = pos.coords.speed;
          this.sog = rawSpeed !== null && !isNaN(rawSpeed) ? rawSpeed * 1.94384 : 0.0;

          const rawHeading = pos.coords.heading;
          if (rawHeading !== null && !isNaN(rawHeading)) {
            this.hdg = rawHeading;
            this.cog = rawHeading;
          }

          sourceLabel.innerText = 'LIVE';
          sourceLabel.style.color = '#3fb950';

          this.accuracyCircle.setLatLng([this.lat, this.lng]);
          this.accuracyCircle.setRadius(pos.coords.accuracy || 15);
          this.renderGraphics();

          if (!this.firstFixDone) {
            map.setView([this.lat, this.lng], 15);
            this.firstFixDone = true;
          }
        },
        (err) => {
          sourceLabel.innerText = 'ERR';
          sourceLabel.style.color = '#f85149';
          alert('GPS Error: ' + err.message);
        },
        { enableHighAccuracy: true, maximumAge: 1000, timeout: 10000 }
      );
      
        } else {
      if (this.watchId !== null) {
        navigator.geolocation.clearWatch(this.watchId);
        this.watchId = null;
      }
      this.lat = PPU_CONFIG.startLat;
      this.lng = PPU_CONFIG.startLng;
      btn.classList.remove('active');
      sourceLabel.innerText = 'SIM';
      sourceLabel.style.color = '#d29922';
      if (simControls) simControls.style.display = 'grid';
      this.accuracyCircle.setRadius(0);
      this.renderGraphics();
      map.setView([this.lat, this.lng], 14);
    }
  },

  togglePrediction() {
    this.predictionOn = !this.predictionOn;
    const btn = document.getElementById('btn-pred-toggle');
    if (btn) {
      btn.innerText = this.predictionOn ? 'ON' : 'OFF';
      btn.classList.toggle('active', this.predictionOn);
    }
    this.renderGraphics();
  },

  update() {
    const loaInput = document.getElementById('anc-loa');
    if (loaInput && parseFloat(loaInput.value) > 0) {
      this.lengthM = parseFloat(loaInput.value);
    }

    if (this.liveMode) return;

    this.hdg = (this.hdg + (this.rot / 60) + 360) % 360;
    this.cog = (this.hdg + 1.0) % 360;
    const rad = (this.hdg * Math.PI) / 180;
    const distDeg = this.sog * 0.0000045;

    this.lat += Math.cos(rad) * distDeg;
    this.lng += Math.sin(rad) * distDeg;

    this.renderGraphics();
  },

  renderGraphics() {
    if (!this.mapRef) return;
    const zoom = this.mapRef.getZoom();

    if (zoom >= 15) {
      this.marker.setOpacity(0);
      const hullCoords = this.computeHullCoords(
        this.lat, this.lng, this.hdg,
        this.lengthM, this.beamM,
        this.gpsFromBowM, this.gpsFromPortM
      );
      this.hullPolygon.setLatLngs(hullCoords);
      this.hullPolygon.setStyle({ opacity: 1, fillOpacity: 0.85 });
    } else {
      this.marker.setLatLng([this.lat, this.lng]);
      this.marker.setOpacity(1);
      const svg = document.getElementById('own-ship-svg');
      if (svg) svg.style.transform = `rotate(${this.hdg}deg)`;
      this.hullPolygon.setStyle({ opacity: 0, fillOpacity: 0 });
    }

    const vecInput = document.getElementById('vec-mins');
    const mins = vecInput ? Math.min(60, Math.max(1, parseFloat(vecInput.value) || 6)) : 6;
    this.vectorMins = mins;

    const cogRad = (this.cog * Math.PI) / 180;
    const distMeters = this.sog * 1852 * (mins / 60);
    const endLat = this.lat + (distMeters * Math.cos(cogRad)) / 111132;
    const endLng = this.lng + (distMeters * Math.sin(cogRad)) / (111320 * Math.cos((this.lat * Math.PI) / 180));
    this.headingLine.setLatLngs([[this.lat, this.lng], [endLat, endLng]]);

    this.ghostHulls.forEach(g => this.mapRef.removeLayer(g));
    this.ghostHulls = new Array();

    if (this.predictionOn && this.sog > 0.2) {
      const predTotalMins = Math.min(mins, 15);
      const steps = 4;
      const stepMins = predTotalMins / steps;

      let simLat = this.lat;
      let simLng = this.lng;
      let simHdg = this.hdg;

      for (let i = 1; i <= steps; i++) {
        const subSeconds = Math.round(stepMins * 60);
        for (let s = 0; s < subSeconds; s += 5) {
          simHdg = (simHdg + (this.rot / 60) * 5 + 360) % 360;
          const r = (simHdg * Math.PI) / 180;
          const stepM = (this.sog * 1852 / 3600) * 5;
          simLat += (stepM * Math.cos(r)) / 111132;
          simLng += (stepM * Math.sin(r)) / (111320 * Math.cos((simLat * Math.PI) / 180));
        }

        const ghostCoords = this.computeHullCoords(
          simLat, simLng, simHdg,
          this.lengthM, this.beamM,
          this.gpsFromBowM, this.gpsFromPortM
        );

        const ghostPoly = L.polygon(ghostCoords, {
          color: '#58a6ff',
          weight: 1.2,
          dashArray: '3, 3',
          fillColor: '#58a6ff',
          fillOpacity: 0.12,
          interactive: false
        }).addTo(this.mapRef);

        this.ghostHulls.push(ghostPoly);
      }
    }
  }
};
