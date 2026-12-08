document.addEventListener('DOMContentLoaded', () => {
  const map = PPUMap.init();
  OwnShip.init(map);
  if (typeof AnchorWatch !== 'undefined') AnchorWatch.init(map);
  if (typeof AISTraffic !== 'undefined') AISTraffic.init(map);
  if (typeof ChartRuler !== 'undefined') ChartRuler.init(map);
  if (typeof ChartOverlay !== 'undefined') ChartOverlay.init(map);
  if (typeof RoutePlanner !== 'undefined') RoutePlanner.init(map);
  if (typeof EblVrm !== 'undefined') EblVrm.init(map);

  const onClick = (id, handler) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('click', handler);
  };

    // Format Decimal Degrees into Marine DDM (e.g. 03°00.123'N)
  const fmtDDM = (val, isLat) => {
    const dir = isLat ? (val >= 0 ? 'N' : 'S') : (val >= 0 ? 'E' : 'W');
    const abs = Math.abs(val);
    const deg = Math.floor(abs);
    const min = ((abs - deg) * 60).toFixed(3).padStart(6, '0');
    const padDeg = String(deg).padStart(isLat ? 2 : 3, '0');
    return `${padDeg}°${min}'${dir}`;
  };

  // Update Cursor Position + True Bearing & Range from Own Ship on mouse move or tablet tap
  const updateCursorHUD = (latlng) => {
    const curPosEl = document.getElementById('hud-cur-pos');
    const curBrgEl = document.getElementById('hud-cur-brg');
    if (!curPosEl || !curBrgEl || !latlng) return;

    curPosEl.innerText = `${fmtDDM(latlng.lat, true)} ${fmtDDM(latlng.lng, false)}`;

    const shipPos = L.latLng(OwnShip.lat, OwnShip.lng);
    const distM = shipPos.distanceTo(latlng);
    const distNM = (distM / 1852).toFixed(2);

    const lat1 = (shipPos.lat * Math.PI) / 180;
    const lat2 = (latlng.lat * Math.PI) / 180;
    const dLng = ((latlng.lng - shipPos.lng) * Math.PI) / 180;
    const y = Math.sin(dLng) * Math.cos(lat2);
    const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
    const brg = (((Math.atan2(y, x) * 180) / Math.PI) + 360) % 360;

    curBrgEl.innerText = `${brg.toFixed(1).padStart(5, '0')}° / ${distNM} NM (${Math.round(distM)}m)`;
  };

  map.on('mousemove', (e) => updateCursorHUD(e.latlng));
  map.on('click', (e) => updateCursorHUD(e.latlng));

  // Opens one tool drawer at a time; hides drawer completely if tapped again
  const toggleDrawerCard = (boxId, btnId) => {
    const drawer = document.getElementById('tool-drawer');
    const cards = [
      ['route-box', 'btn-route'],
      ['overlay-box', 'btn-overlay'],
      ['ship-dim-box', 'btn-ship-dim'],
      ['ais-box', 'btn-ais'],
      ['anchor-box', 'btn-anchor']
    ];

    let anyOpen = false;
    cards.forEach(([bId, buttonId]) => {
      const box = document.getElementById(bId);
      const btn = document.getElementById(buttonId);
      if (!box || !btn) return;
      if (bId === boxId) {
        const willOpen = box.classList.contains('hidden');
        box.classList.toggle('hidden', !willOpen);
        btn.classList.toggle('active', willOpen);
        if (willOpen) anyOpen = true;
      } else {
        box.classList.add('hidden');
        btn.classList.remove('active');
      }
    });

    if (drawer) drawer.classList.toggle('hidden', !anyOpen);
  };

  // 1. Waypoint Route & Safe Corridor
  onClick('btn-route', () => toggleDrawerCard('route-box', 'btn-route'));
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

  // 2. Multi-Chart Image Overlay
  onClick('btn-overlay', () => toggleDrawerCard('overlay-box', 'btn-overlay'));

  const ovlFile = document.getElementById('ovl-file');
  if (ovlFile) {
    ovlFile.addEventListener('change', (e) => {
      ChartOverlay.handleFileSelect(e.target.files[0]);
      e.target.value = '';
    });
  }

  const ovlOpacity = document.getElementById('ovl-opacity');
  if (ovlOpacity) {
    ovlOpacity.addEventListener('input', (e) => {
      const pct = Math.min(100, Math.max(10, parseFloat(e.target.value) || 75));
      ChartOverlay.setOpacityAll(pct / 100);
    });
  }

  onClick('btn-ovl-pins', () => ChartOverlay.togglePins());
  onClick('btn-ovl-clear', () => ChartOverlay.clearAll());

  // 3. Own-Ship Dimensions, Vector & Predictor
  onClick('btn-ship-dim', () => toggleDrawerCard('ship-dim-box', 'btn-ship-dim'));
  onClick('btn-pred-toggle', () => OwnShip.togglePrediction());

  const vecInput = document.getElementById('vec-mins');
  if (vecInput) {
    vecInput.addEventListener('input', () => OwnShip.renderGraphics());
  }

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
    if (typeof EblVrm !== 'undefined') EblVrm.updateShipPosition(OwnShip.lat, OwnShip.lng);

    document.getElementById('val-hdg').innerText = OwnShip.hdg.toFixed(1).padStart(5, '0');
    document.getElementById('val-cog').innerText = OwnShip.cog.toFixed(1).padStart(5, '0');
    document.getElementById('val-sog').innerText = OwnShip.sog.toFixed(1);
    document.getElementById('val-rot').innerText = (OwnShip.rot >= 0 ? '+' : '') + OwnShip.rot.toFixed(1);
     const shipHudEl = document.getElementById('hud-ship-pos');
    if (shipHudEl) shipHudEl.innerText = `${fmtDDM(OwnShip.lat, true)} ${fmtDDM(OwnShip.lng, false)}`;
  }, 1000);

        
  // Simulator Inputs
  const spdInput = document.getElementById('ctrl-spd');
  if (spdInput) {
    spdInput.addEventListener('input', (e) => {
      OwnShip.sog = parseFloat(e.target.value) || 0;
    });
  }

  const rotInput = document.getElementById('ctrl-rot');
  if (rotInput) {
    rotInput.addEventListener('input', (e) => {
      OwnShip.rot = parseFloat(e.target.value) || 0;
    });
  }

  // Day / Night Mode Toggle
  onClick('btn-mode', () => {
    document.body.classList.toggle('night-mode');
    const isNight = document.body.classList.contains('night-mode');
    document.getElementById('btn-mode').innerText = isNight ? '☀️' : '🌙';
  });

  // Live Device GPS Toggle
  onClick('btn-gps', () => OwnShip.toggleLiveGPS(map));

  // 4. AIS Receiver Panel & Controls
  onClick('btn-ais', () => toggleDrawerCard('ais-box', 'btn-ais'));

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

  // 5. Anchor Watch Panel & Buttons
  onClick('btn-anchor', () => {
    toggleDrawerCard('anchor-box', 'btn-anchor');
    AnchorWatch.panelOpen = !document.getElementById('anchor-box').classList.contains('hidden');
    if (AnchorWatch.panelOpen && !AnchorWatch.active) {
      AnchorWatch.updateInputsFromDecimal(OwnShip.lat, OwnShip.lng);
    }
  });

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

// Dedicated Bottom-Right EBL / VRM Controls
onClick('btn-ev-toggle', () => EblVrm.toggleActive());
onClick('btn-ev-ship', () => EblVrm.centerOnShip());
onClick('btn-ev-offset', () => EblVrm.startOffsetPick());
['ev-brg', 'ev-rng', 'ev-unit'].forEach(id => {
  const el = document.getElementById(id);
  if (el) el.addEventListener('input', () => EblVrm.updateFromInputs());
});

  // Center on Own Ship
  onClick('btn-center', () => map.setView([OwnShip.lat, OwnShip.lng], 15));
});
