document.addEventListener('DOMContentLoaded', () => {
  const map = PPUMap.init();
  OwnShip.init(map);
  if (typeof AnchorWatch !== 'undefined') AnchorWatch.init(map);
  if (typeof AISTraffic !== 'undefined') AISTraffic.init(map);
  if (typeof ChartRuler !== 'undefined') ChartRuler.init(map);
  if (typeof ChartOverlay !== 'undefined') ChartOverlay.init(map);
  if (typeof RoutePlanner !== 'undefined') RoutePlanner.init(map);

  const onClick = (id, handler) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('click', handler);
  };

  // Show / Hide Dashboard Panel
  onClick('btn-panel', (e) => {
    const panel = document.getElementById('conning-panel');
    if (panel) {
      panel.classList.toggle('hidden');
      e.currentTarget.classList.toggle('active', !panel.classList.contains('hidden'));
    }
  });
    // Speed Vector & Curved Ship Prediction
  onClick('btn-pred-toggle', () => OwnShip.togglePrediction());
  const vecInput = document.getElementById('vec-mins');
  if (vecInput) {
    vecInput.addEventListener('input', () => OwnShip.renderGraphics());
  }

    // Waypoint Route & Safe Corridor
  onClick('btn-route', (e) => {
    const box = document.getElementById('route-box');
    if (box) {
      box.classList.toggle('hidden');
      e.currentTarget.classList.toggle('active', !box.classList.contains('hidden'));
    }
  });

  onClick('btn-rt-add-coord', () => RoutePlanner.addWaypointFromInputs());
  onClick('btn-rt-draw', () => RoutePlanner.toggleDrawing());
  onClick('btn-rt-reverse', () => RoutePlanner.reverseRoute());
  onClick('btn-rt-clear', () => RoutePlanner.clearAll());

  ['rt-port-m', 'rt-stbd-m'].forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener('input', () => {
        RoutePlanner.redraw();
        RoutePlanner.saveRoute();
      });
    }
  });

  // Multi-Chart Image Overlay
  onClick('btn-overlay', (e) => {
    const box = document.getElementById('overlay-box');
    if (box) {
      box.classList.toggle('hidden');
      e.currentTarget.classList.toggle('active', !box.classList.contains('hidden'));
    }
  });

    const ovlFile = document.getElementById('ovl-file');
  if (ovlFile) {
    ovlFile.addEventListener('change', (e) => {
      if (typeof ChartOverlay === 'undefined') {
        alert('Error: js/chart-overlay.js is missing or empty!');
        return;
      }
      ChartOverlay.handleFileSelect(e.target.files[0]);
      e.target.value = '';
    });
  }

  const ovlOpacity = document.getElementById('ovl-opacity');
  if (ovlOpacity) {
    ovlOpacity.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      document.getElementById('lbl-ovl-op').innerText = Math.round(val * 100) + '%';
      ChartOverlay.setOpacityAll(val);
    });
  }

  onClick('btn-ovl-pins', () => ChartOverlay.togglePins());
  onClick('btn-ovl-clear', () => {
    ChartOverlay.clearAll();
    ChartOverlay.setStatus('All chart images removed.');
  });

  // Own-Ship L x W Dimension Settings
  onClick('btn-ship-dim', (e) => {
    const box = document.getElementById('ship-dim-box');
    if (box) {
      box.classList.toggle('hidden');
      e.currentTarget.classList.toggle('active', !box.classList.contains('hidden'));
    }
  });

  onClick('btn-ship-apply', () => {
    const loa = parseFloat(document.getElementById('ship-loa').value) || 280;
    const beam = parseFloat(document.getElementById('ship-beam').value) || 40;
    const bridgeFromAft = parseFloat(document.getElementById('ship-bridge-aft').value);

    const validAft = !isNaN(bridgeFromAft) ? Math.min(Math.max(0, bridgeFromAft), loa) : loa / 2;
    OwnShip.lengthM = loa;
    OwnShip.beamM = beam;
    OwnShip.gpsFromBowM = loa - validAft;
    OwnShip.gpsFromPortM = beam / 2;

    const ancLoa = document.getElementById('anc-loa');
    if (ancLoa) ancLoa.value = loa;

    const lbl = document.getElementById('ship-dim-label');
    if (lbl) lbl.innerText = `${loa}m × ${beam}m`;
    OwnShip.renderGraphics();
  });

  // Main 1-Second Navigation & Telemetry Loop
  setInterval(() => {
    OwnShip.update();
    if (typeof AISTraffic !== 'undefined') AISTraffic.update();
    if (typeof AnchorWatch !== 'undefined') AnchorWatch.check(OwnShip.lat, OwnShip.lng);
    if (typeof RoutePlanner !== 'undefined') RoutePlanner.checkShip(OwnShip.lat, OwnShip.lng);

    document.getElementById('val-hdg').innerText = OwnShip.hdg.toFixed(1).padStart(5, '0');
    document.getElementById('val-cog').innerText = OwnShip.cog.toFixed(1).padStart(5, '0');
    document.getElementById('val-sog').innerText = OwnShip.sog.toFixed(1);
    document.getElementById('val-rot').innerText = (OwnShip.rot >= 0 ? '+' : '') + OwnShip.rot.toFixed(1);
  }, 1000);

  // Simulator Sliders
  const spdSlider = document.getElementById('ctrl-spd');
  if (spdSlider) {
    spdSlider.addEventListener('input', (e) => {
      OwnShip.sog = parseFloat(e.target.value);
      document.getElementById('lbl-spd').innerText = OwnShip.sog.toFixed(1) + ' kn';
    });
  }

  const rotSlider = document.getElementById('ctrl-rot');
  if (rotSlider) {
    rotSlider.addEventListener('input', (e) => {
      OwnShip.rot = parseFloat(e.target.value);
      document.getElementById('lbl-rot').innerText = OwnShip.rot.toFixed(1) + ' °/min';
    });
  }

  // Day / Night Mode Toggle
  onClick('btn-mode', () => {
    document.body.classList.toggle('night-mode');
    const isNight = document.body.classList.contains('night-mode');
    document.getElementById('mode-label').innerText = isNight ? 'NIGHT' : 'DAY';
    document.getElementById('btn-mode').innerText = isNight ? '☀️' : '🌙';
  });

  // Live Device GPS Toggle
  onClick('btn-gps', () => OwnShip.toggleLiveGPS(map));

  // AIS Receiver Panel & Controls
  onClick('btn-ais', (e) => {
    const box = document.getElementById('ais-box');
    if (box) {
      box.classList.toggle('hidden');
      e.currentTarget.classList.toggle('active', !box.classList.contains('hidden'));
    }
  });

  const aisMode = document.getElementById('ais-mode');
  if (aisMode) {
    aisMode.addEventListener('change', (e) => {
      const val = e.target.value;
      document.getElementById('ais-wifi-fields').classList.toggle('hidden', val !== 'wifi');
      document.getElementById('ais-net-fields').classList.toggle('hidden', val !== 'internet');
    });
  }

  onClick('btn-ais-connect', () => AISTraffic.connect());
  onClick('btn-ais-clear', () => AISTraffic.clearAll());

  // Anchor Watch Panel & Buttons
  onClick('btn-anchor', () => AnchorWatch.togglePanel(OwnShip.lat, OwnShip.lng));
  onClick('btn-anc-ship', () => AnchorWatch.setAnchor(OwnShip.lat, OwnShip.lng));
  onClick('btn-anc-pick', () => AnchorWatch.startPicking());
  onClick('btn-anc-set', () => {
    const coords = AnchorWatch.readDecimalFromInputs();
    AnchorWatch.setAnchor(coords.lat, coords.lng);
    if (!isNaN(coords.lat) && !isNaN(coords.lng)) {
      map.panTo([coords.lat, coords.lng]);
    }
  });
  onClick('btn-anc-clear', () => AnchorWatch.clear());

  // Distance & Bearing Ruler
  onClick('btn-ruler', () => ChartRuler.toggle());
  onClick('btn-ruler-clear', () => {
    ChartRuler.clearGraphics();
    ChartRuler.updateBanner('Ruler Active: Tap first point (A) on the chart.');
  });

  // Center on Own Ship
  onClick('btn-center', () => map.setView([OwnShip.lat, OwnShip.lng], 15));
});
