const ChartRuler = {
  active: false,
  mapRef: null,
  points: [],
  markers: [],
  line: null,

  init(map) {
    this.mapRef = map;

    map.on('click', (e) => {
      if (!this.active) return;

      // Reset if a 2-point measurement already exists
      if (this.points.length >= 2) {
        this.clearGraphics();
      }

      this.points.push(e.latlng);
      const label = this.points.length === 1 ? 'A' : 'B';
      this.addPointMarker(e.latlng, label, this.points.length - 1);

      if (this.points.length === 1) {
        this.updateBanner('Tap second point (B) on the chart...');
      } else if (this.points.length === 2) {
        this.drawMeasurement();
      }
    });
  },

  toggle() {
    this.active = !this.active;
    const btn = document.getElementById('btn-ruler');
    const banner = document.getElementById('ruler-banner');

    if (this.active) {
      btn.classList.add('active');
      document.getElementById('map').style.cursor = 'crosshair';
      banner.classList.remove('hidden');
      this.updateBanner('Ruler Active: Tap first point (A) on the chart.');
    } else {
      btn.classList.remove('active');
      document.getElementById('map').style.cursor = '';
      banner.classList.add('hidden');
      this.clearGraphics();
    }
  },

  addPointMarker(latlng, label, index) {
    const icon = L.divIcon({
      className: '',
      html: `<div style="width:22px; height:22px; border-radius:50%; background:#ff7b72; color:#0d1117; font-weight:bold; font-size:12px; display:flex; align-items:center; justify-content:center; border:2px solid #ffffff; box-shadow:0 2px 6px rgba(0,0,0,0.6);">${label}</div>`,
      iconSize: new L.Point(22, 22),
      iconAnchor: new L.Point(11, 11)
    });

    const marker = L.marker(latlng, { icon, draggable: true }).addTo(this.mapRef);

    // Live recalculation when user drags Point A or B with finger/mouse
    marker.on('drag', (e) => {
      this.points[index] = e.target.getLatLng();
      if (this.points.length === 2) {
        this.drawMeasurement();
      }
    });

    this.markers.push(marker);
  },

  drawMeasurement() {
    if (this.line) {
      this.mapRef.removeLayer(this.line);
    }

    this.line = L.polyline(this.points, {
      color: '#ff7b72',
      weight: 3,
      dashArray: '6, 4'
    }).addTo(this.mapRef);

    const p1 = this.points[0];
    const p2 = this.points[1];

    // Distance in meters & nautical miles
    const distMeters = p1.distanceTo(p2);
    const distNM = distMeters / 1852;

    // True Bearing from A to B
    const lat1 = (p1.lat * Math.PI) / 180;
    const lat2 = (p2.lat * Math.PI) / 180;
    const dLng = ((p2.lng - p1.lng) * Math.PI) / 180;

    const y = Math.sin(dLng) * Math.cos(lat2);
    const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
    const brng = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
    const revBrng = (brng + 180) % 360;

    this.updateBanner(
      `Dist: <strong>${Math.round(distMeters)} m</strong> (${distNM.toFixed(2)} NM) &nbsp;|&nbsp; Brg: <strong>${brng.toFixed(1).padStart(5, '0')}°</strong> (Rev: ${revBrng.toFixed(1).padStart(5, '0')}°)`
    );
  },

  clearGraphics() {
    this.points = [];
    this.markers.forEach(m => this.mapRef.removeLayer(m));
    this.markers = [];
    if (this.line) {
      this.mapRef.removeLayer(this.line);
      this.line = null;
    }
  },

  updateBanner(htmlText) {
    document.getElementById('ruler-text').innerHTML = htmlText;
  }
};
