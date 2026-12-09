const WaterSimulator = {
  // Safe deep-water starting point in Port Klang North Channel Fairway
  WATER_START: { lat: 3.038333, lng: 101.338333, hdg: 140.0 },

  // Default Port Klang North Channel Loop (used for OwnShip if no user route is plotted)
  DEFAULT_CHANNEL_TRACK: [
    { lat: 3.0685, lng: 101.3145 }, // Outer North Fairway
    { lat: 3.0383, lng: 101.3383 }, // North Channel Mid (PK 7 / PK 8)
    { lat: 3.0120, lng: 101.3585 }, // Northport Approach (PK 9 / PK 10)
    { lat: 2.9965, lng: 101.3645 }, // Northport Basin Turn
    { lat: 3.0120, lng: 101.3585 }, // Outbound Leg 1
    { lat: 3.0383, lng: 101.3383 }, // Outbound Leg 2
    { lat: 3.0685, lng: 101.3145 }  // Outbound Leg 3
  ],

  // Dedicated Deep-Water Shipping Lanes for Simulated AIS Targets
  AIS_LANES: {
    // MV KLANG EXPRESS — North Channel Outbound / Inbound
    '533120491': [
      { lat: 3.0010, lng: 101.3635 },
      { lat: 3.0155, lng: 101.3560 },
      { lat: 3.0410, lng: 101.3360 },
      { lat: 3.0710, lng: 101.3120 },
      { lat: 3.0410, lng: 101.3360 },
      { lat: 3.0155, lng: 101.3560 },
      { lat: 3.0010, lng: 101.3635 }
    ],
    // MT SELANGOR STAR — South Channel / Westports Fairway
    '533008112': [
      { lat: 2.8950, lng: 101.2680 },
      { lat: 2.9260, lng: 101.2920 },
      { lat: 2.9560, lng: 101.3150 },
      { lat: 2.9820, lng: 101.3410 },
      { lat: 2.9560, lng: 101.3150 },
      { lat: 2.9260, lng: 101.2920 },
      { lat: 2.8950, lng: 101.2680 }
    ],
    // PILOT BOAT PK-04 — Kuala Klang / Pilot Boarding Area
    '533991004': [
      { lat: 2.9980, lng: 101.3610 },
      { lat: 3.0180, lng: 101.3520 },
      { lat: 3.0350, lng: 101.3410 },
      { lat: 3.0180, lng: 101.3520 },
      { lat: 2.9980, lng: 101.3610 }
    ]
  },

  aisProgress: {},
  autoSail: true,
  wpIndex: 1,
  lastRouteSig: '',
  origUpdate: null,
  origToggleLiveGPS: null,
  origAisUpdate: null,

  init() {
    if (typeof OwnShip !== 'undefined') {
      if (typeof PPU_CONFIG !== 'undefined') {
        PPU_CONFIG.startLat = this.WATER_START.lat;
        PPU_CONFIG.startLng = this.WATER_START.lng;
      }

      if (!OwnShip.liveMode) {
        OwnShip.lat = this.WATER_START.lat;
        OwnShip.lng = this.WATER_START.lng;
        OwnShip.hdg = this.WATER_START.hdg;
        OwnShip.cog = this.WATER_START.hdg;
        OwnShip.renderGraphics();
        if (OwnShip.mapRef) {
          OwnShip.mapRef.setView([OwnShip.lat, OwnShip.lng], 14);
        }
      }

      this.origUpdate = OwnShip.update.bind(OwnShip);
      OwnShip.update = () => {
        if (OwnShip.liveMode) {
          this.origUpdate();
          return;
        }
        this.stepWaterSimulation();
      };

      this.origToggleLiveGPS = OwnShip.toggleLiveGPS.bind(OwnShip);
      OwnShip.toggleLiveGPS = (map) => {
        this.origToggleLiveGPS(map);
        if (!OwnShip.liveMode) {
          OwnShip.lat = this.WATER_START.lat;
          OwnShip.lng = this.WATER_START.lng;
          OwnShip.hdg = this.WATER_START.hdg;
          OwnShip.cog = this.WATER_START.hdg;
          this.wpIndex = 1;
          OwnShip.renderGraphics();
        }
      };
    }

    // Wrap AISTraffic.update() so simulated AIS targets sail strictly in deep water lanes
    if (typeof AISTraffic !== 'undefined') {
      this.origAisUpdate = AISTraffic.update.bind(AISTraffic);
      AISTraffic.update = () => {
        if (AISTraffic.mode !== 'sim') {
          this.origAisUpdate();
          return;
        }
        this.stepAisWaterSimulation();
      };
      this.resetAisToWaterLanes();
    }

    this.injectSimToggleButton();
  },

  resetAisToWaterLanes() {
    if (typeof AISTraffic === 'undefined' || !AISTraffic.vessels) return;
    Object.entries(AISTraffic.vessels).forEach(([mmsi, v]) => {
      const lane = this.AIS_LANES[mmsi];
      if (lane && lane.length >= 2) {
        v.lat = lane[0].lat;
        v.lng = lane[0].lng;
        v.hdg = this.getBearing(lane[0].lat, lane[0].lng, lane[1].lat, lane[1].lng);
        this.aisProgress[mmsi] = 1;
      }
    });
    if (typeof AISTraffic.renderAll === 'function') AISTraffic.renderAll();
  },

  stepAisWaterSimulation() {
    if (typeof AISTraffic === 'undefined' || !AISTraffic.vessels) return;

    Object.entries(AISTraffic.vessels).forEach(([mmsi, v]) => {
      const lane = this.AIS_LANES[mmsi] || this.DEFAULT_CHANNEL_TRACK;
      if (this.aisProgress[mmsi] === undefined) {
        v.lat = lane[0].lat;
        v.lng = lane[0].lng;
        this.aisProgress[mmsi] = 1;
      }

      let idx = this.aisProgress[mmsi];
      if (idx >= lane.length) idx = 1;

      const target = lane[idx];
      const distM = this.getDistanceMeters(v.lat, v.lng, target.lat, target.lng);

      if (distM < 160) {
        idx++;
        if (idx >= lane.length) {
          idx = 1;
          v.lat = lane[0].lat;
          v.lng = lane[0].lng;
        }
        this.aisProgress[mmsi] = idx;
      } else {
        const desiredHdg = this.getBearing(v.lat, v.lng, target.lat, target.lng);
        const diff = ((desiredHdg - v.hdg + 540) % 360) - 180;
        const turnStep = Math.max(-0.8, Math.min(0.8, diff * 0.3));
        v.hdg = (v.hdg + turnStep + 360) % 360;
      }

      const spdKn = v.spd || 10.0;
      const stepM = (spdKn * 1852) / 3600;
      const rad = (v.hdg * Math.PI) / 180;
      v.lat += (stepM * Math.cos(rad)) / 111132;
      v.lng += (stepM * Math.sin(rad)) / (111320 * Math.cos((v.lat * Math.PI) / 180));
    });

    if (typeof AISTraffic.renderAll === 'function') AISTraffic.renderAll();
    if (typeof AISTraffic.updateInfo === 'function') AISTraffic.updateInfo();
  },

  getActiveTrack() {
    if (typeof RoutePlanner !== 'undefined' && RoutePlanner.waypoints && RoutePlanner.waypoints.length >= 2) {
      return RoutePlanner.waypoints.map(w => ({ lat: w.lat, lng: w.lng }));
    }
    return this.DEFAULT_CHANNEL_TRACK;
  },

  getBearing(lat1, lng1, lat2, lng2) {
    const r1 = (lat1 * Math.PI) / 180;
    const r2 = (lat2 * Math.PI) / 180;
    const dLng = ((lng2 - lng1) * Math.PI) / 180;
    const y = Math.sin(dLng) * Math.cos(r2);
    const x = Math.cos(r1) * Math.sin(r2) - Math.sin(r1) * Math.cos(r2) * Math.cos(dLng);
    return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  },

  getDistanceMeters(lat1, lng1, lat2, lng2) {
    const R = 6371000;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLng = ((lng2 - lng1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  },

  stepWaterSimulation() {
    const loaInput = document.getElementById('anc-loa');
    if (loaInput && parseFloat(loaInput.value) > 0) {
      OwnShip.lengthM = parseFloat(loaInput.value);
    }

    if (this.autoSail && OwnShip.sog > 0.1) {
      const track = this.getActiveTrack();
      const sig = track.map(p => `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`).join('|');

      if (sig !== this.lastRouteSig) {
        this.lastRouteSig = sig;
        this.wpIndex = 1;
        OwnShip.lat = track[0].lat;
        OwnShip.lng = track[0].lng;
        OwnShip.hdg = this.getBearing(track[0].lat, track[0].lng, track[1].lat, track[1].lng);
      }

      if (this.wpIndex >= track.length) {
        this.wpIndex = 1;
        OwnShip.lat = track[0].lat;
        OwnShip.lng = track[0].lng;
      }

      const target = track[this.wpIndex];
      const distToWp = this.getDistanceMeters(OwnShip.lat, OwnShip.lng, target.lat, target.lng);

      if (distToWp < 180) {
        this.wpIndex++;
        if (this.wpIndex >= track.length) {
          this.wpIndex = 1;
          OwnShip.lat = track[0].lat;
          OwnShip.lng = track[0].lng;
        }
      } else {
        const desiredHdg = this.getBearing(OwnShip.lat, OwnShip.lng, target.lat, target.lng);
        const diff = ((desiredHdg - OwnShip.hdg + 540) % 360) - 180;
        const maxTurnPerSec = 0.6;
        const turnStep = Math.max(-maxTurnPerSec, Math.min(maxTurnPerSec, diff * 0.25));
        OwnShip.rot = Number((turnStep * 60).toFixed(1));
        OwnShip.hdg = (OwnShip.hdg + turnStep + 360) % 360;
      }
    } else {
      OwnShip.hdg = (OwnShip.hdg + (OwnShip.rot / 60) + 360) % 360;
    }

    OwnShip.cog = OwnShip.hdg;

    const rad = (OwnShip.hdg * Math.PI) / 180;
    const stepMeters = (OwnShip.sog * 1852) / 3600;
    OwnShip.lat += (stepMeters * Math.cos(rad)) / 111132;
    OwnShip.lng += (stepMeters * Math.sin(rad)) / (111320 * Math.cos((OwnShip.lat * Math.PI) / 180));

    OwnShip.renderGraphics();
  },

  toggleAutoSail() {
    this.autoSail = !this.autoSail;
    const btn = document.getElementById('btn-water-autopilot');
    if (btn) {
      btn.innerText = this.autoSail ? 'Auto-Water: ON' : 'Auto-Water: OFF';
      btn.style.background = this.autoSail ? '#238636' : '#30363d';
    }
  },

  injectSimToggleButton() {
    const simControls = document.getElementById('sim-controls');
    if (!simControls || document.getElementById('btn-water-autopilot')) return;

    const btn = document.createElement('button');
    btn.id = 'btn-water-autopilot';
    btn.type = 'button';
    btn.innerText = 'Auto-Water: ON';
    btn.style.cssText = 'background:#238636; color:#fff; border:1px solid #30363d; border-radius:4px; padding:4px 8px; font-size:11px; font-weight:700; cursor:pointer; grid-column: 1 / -1;';
    btn.onclick = () => this.toggleAutoSail();
    simControls.appendChild(btn);
  }
};

document.addEventListener('DOMContentLoaded', () => {
  setTimeout(() => WaterSimulator.init(), 80);
});
