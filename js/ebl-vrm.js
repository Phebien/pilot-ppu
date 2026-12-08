const EblVrm = {
  active: false,
  offsetMode: false,
  pickingOffset: false,
  mapRef: null,
  origin: null,
  eblBearing: 0,
  vrmMeters: 500,
  vrmCircle: null,
  eblLine: null,
  originPin: null,
  handlePin: null,

  init(map) {
    this.mapRef = map;

    map.on('click', (e) => {
      if (!this.pickingOffset) return;
      this.pickingOffset = false;
      this.offsetMode = true;
      this.origin = e.latlng;
      document.getElementById('map').style.cursor = '';

      const btnOff = document.getElementById('btn-ev-offset');
      if (btnOff) {
        btnOff.innerText = 'Offset (Pinned)';
        btnOff.classList.add('active');
      }
      this.render();
    });
  },

    toggleActive() {
    this.active = !this.active;
    const btn = document.getElementById('btn-ev-toggle');
    const controls = document.getElementById('ev-controls');
    if (btn) {
      btn.innerText = this.active ? 'ON' : 'OFF';
      btn.classList.toggle('active', this.active);
    }
    if (controls) {
      controls.classList.toggle('hidden', !this.active);
    }

    if (this.active) {
      if (!this.offsetMode) {
        this.origin = L.latLng(OwnShip.lat, OwnShip.lng);
      }
      this.render();
    } else {
      this.clearGraphics();
    }
  },

  centerOnShip() {
    this.offsetMode = false;
    this.pickingOffset = false;
    document.getElementById('map').style.cursor = '';

    const btnOff = document.getElementById('btn-ev-offset');
    if (btnOff) {
      btnOff.innerText = 'Offset on Chart';
      btnOff.classList.remove('active');
    }

    if (!this.active) this.toggleActive();
    else {
      this.origin = L.latLng(OwnShip.lat, OwnShip.lng);
      this.render();
    }
  },

  startOffsetPick() {
    if (!this.active) this.toggleActive();
    this.pickingOffset = true;
    document.getElementById('map').style.cursor = 'crosshair';
    const info = document.getElementById('ev-info');
    if (info) info.innerText = 'Tap anywhere on chart to drop EBL/VRM origin...';
  },

  updateFromInputs() {
    const brgIn = parseFloat(document.getElementById('ev-brg')?.value);
    const rngIn = parseFloat(document.getElementById('ev-rng')?.value);
    const unit = document.getElementById('ev-unit')?.value || 'm';

    if (!isNaN(brgIn)) this.eblBearing = ((brgIn % 360) + 360) % 360;
    if (!isNaN(rngIn) && rngIn > 0) {
      this.vrmMeters = unit === 'nm' ? rngIn * 1852 : rngIn;
    }
    if (this.active) this.render();
  },

  // Called every second by app.js so EBL/VRM follows ship when centered on vessel
  updateShipPosition(lat, lng) {
    if (!this.active || this.offsetMode) return;
    this.origin = L.latLng(lat, lng);
    this.render();
  },

  destPoint(latlng, bearingDeg, distMeters) {
    const rad = (bearingDeg * Math.PI) / 180;
    const dLat = (distMeters * Math.cos(rad)) / 111132;
    const dLng = (distMeters * Math.sin(rad)) / (111320 * Math.cos((latlng.lat * Math.PI) / 180));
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

  render() {
    if (!this.mapRef || !this.active || !this.origin) return;

    // 1. VRM Circle
    if (!this.vrmCircle) {
      this.vrmCircle = L.circle(this.origin, {
        radius: this.vrmMeters,
        color: '#a371f7',
        weight: 2,
        dashArray: '6, 4',
        fillColor: '#a371f7',
        fillOpacity: 0.05,
        interactive: false
      }).addTo(this.mapRef);
    } else {
      this.vrmCircle.setLatLng(this.origin);
      this.vrmCircle.setRadius(this.vrmMeters);
    }

    // 2. EBL Line (extends 3x VRM radius so bearing line is easy to sight)
    const lineEnd = this.destPoint(this.origin, this.eblBearing, Math.max(this.vrmMeters * 2.5, 1500));
    if (!this.eblLine) {
      this.eblLine = L.polyline([this.origin, lineEnd], {
        color: '#a371f7',
        weight: 2,
        dashArray: '8, 4',
        interactive: false
      }).addTo(this.mapRef);
    } else {
      this.eblLine.setLatLngs([this.origin, lineEnd]);
    }

    // 3. Draggable Handle on the VRM/EBL intersection (adjusts BOTH Bearing & Range by touch!)
    const handlePos = this.destPoint(this.origin, this.eblBearing, this.vrmMeters);
    if (!this.handlePin) {
      const hIcon = L.divIcon({
        className: '',
        html: `<div style="width:20px; height:20px; border-radius:50%; background:#a371f7; border:2px solid #ffffff; box-shadow:0 2px 6px rgba(0,0,0,0.8); cursor:move;"></div>`,
        iconSize: new L.Point(20, 20),
        iconAnchor: new L.Point(10, 10)
      });
      this.handlePin = L.marker(handlePos, { icon: hIcon, draggable: true }).addTo(this.mapRef);
      this.handlePin.on('drag', (e) => {
        const pos = e.target.getLatLng();
        this.eblBearing = this.getBearing(this.origin, pos);
        this.vrmMeters = Math.max(10, this.origin.distanceTo(pos));
        this.syncInputs();
        this.render();
      });
    } else {
      this.handlePin.setLatLng(handlePos);
    }

    // 4. Draggable Origin Pin (only shown when Offset Mode is active)
    if (this.offsetMode) {
      if (!this.originPin) {
        const oIcon = L.divIcon({
          className: '',
          html: `<div style="width:18px; height:18px; border-radius:50%; background:#d29922; border:2px solid #ffffff; box-shadow:0 2px 6px rgba(0,0,0,0.8); cursor:move;"></div>`,
          iconSize: new L.Point(18, 18),
          iconAnchor: new L.Point(9, 9)
        });
        this.originPin = L.marker(this.origin, { icon: oIcon, draggable: true }).addTo(this.mapRef);
        this.originPin.on('drag', (e) => {
          this.origin = e.target.getLatLng();
          this.render();
        });
      } else {
        this.originPin.setLatLng(this.origin);
      }
    } else if (this.originPin) {
      this.mapRef.removeLayer(this.originPin);
      this.originPin = null;
    }

    this.updateReadout();
  },

  syncInputs() {
    const brgEl = document.getElementById('ev-brg');
    const rngEl = document.getElementById('ev-rng');
    const unit = document.getElementById('ev-unit')?.value || 'm';
    if (brgEl) brgEl.value = this.eblBearing.toFixed(1);
    if (rngEl) rngEl.value = unit === 'nm' ? (this.vrmMeters / 1852).toFixed(2) : Math.round(this.vrmMeters);
  },

  updateReadout() {
    const info = document.getElementById('ev-info');
    if (!info) return;
    const nm = (this.vrmMeters / 1852).toFixed(2);
    const modeTxt = this.offsetMode ? 'OFFSET' : 'SHIP CENTER';
    info.innerText = `[${modeTxt}] EBL: ${this.eblBearing.toFixed(1).padStart(5, '0')}° | VRM: ${Math.round(this.vrmMeters)} m (${nm} NM)`;
  },

  clearGraphics() {
    if (this.vrmCircle) { this.mapRef.removeLayer(this.vrmCircle); this.vrmCircle = null; }
    if (this.eblLine) { this.mapRef.removeLayer(this.eblLine); this.eblLine = null; }
    if (this.handlePin) { this.mapRef.removeLayer(this.handlePin); this.handlePin = null; }
    if (this.originPin) { this.mapRef.removeLayer(this.originPin); this.originPin = null; }
  }
};
