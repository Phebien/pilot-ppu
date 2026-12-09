const PPUMap = {
  map: null,
  init() {
    this.map = L.map('map', {
      zoomControl: false,
      attributionControl: false
    }).setView([PPU_CONFIG.startLat, PPU_CONFIG.startLng], PPU_CONFIG.defaultZoom);

    L.control.zoom({ position: 'bottomleft' }).addTo(this.map);

    // 1. Official OpenSeaMap Base (OpenStreetMap Standard — Free, Zero API Key)
    const osmStandardBase = ['https://tile', 'openstreetmap', 'org/'].join('.');
    const openSeaMapBase = L.tileLayer(osmStandardBase + '{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© OpenStreetMap contributors'
    });

    // 2. Free Satellite Imagery (Esri World Imagery — Wharves, Dolphins & Berths)
    const esriBase = ['https://server', 'arcgisonline', 'com/ArcGIS/rest/services/'].join('.');
    const esriSat = L.tileLayer(esriBase + 'World_Imagery/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 19,
      attribution: '© Esri'
    });

    // 3. Free Daylight Chart (Esri World Topo)
    const esriTopo = L.tileLayer(esriBase + 'World_Topo_Map/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 19,
      attribution: '© Esri'
    });

    // 4. Offline QGIS / ENC Chart
    const offlineEnc = L.tileLayer('charts/{z}/{x}/{y}.png', {
      minZoom: 8,
      maxZoom: 18,
      tms: false,
      errorTileUrl: ''
    });

    // 5. OpenSeaMap Nautical Seamarks Overlay (Buoys, Lights, Beacons & TSS)
    const osmSeamarkBase = ['https://tiles', 'openseamap', 'org/seamark/'].join('.');
    const openSeaMap = L.tileLayer(osmSeamarkBase + '{z}/{x}/{y}.png', {
      maxZoom: 18,
      opacity: 0.95,
      zIndex: 250,
      attribution: '© OpenSeaMap'
    });

    // 6. Bathymetry / Water Depth Contours Overlay
    const gebcoUrl = ['https://wms', 'gebco', 'net/mapserv'].join('.');
    const waterDepths = L.tileLayer.wms(gebcoUrl, {
      layers: 'GEBCO_LATEST',
      format: 'image/png',
      transparent: true,
      opacity: 0.45,
      zIndex: 200,
      attribution: '© GEBCO / OpenSeaMap'
    });

    // Set Official OpenSeaMap Base + Seamarks as default
    openSeaMapBase.addTo(this.map);
    openSeaMap.addTo(this.map);

    const baseMaps = {
      "🗺️ OpenSeaMap Official Base": openSeaMapBase,
      "🛰️ Satellite + Berths (Esri)": esriSat,
      "🧭 Daylight Chart (Esri)": esriTopo,
      "Offline QGIS / ENC Chart": offlineEnc
    };

    const overlayMaps = {
      "🌊 OpenSeaMap Seamarks & TSS": openSeaMap,
      "📉 Water Depths (Bathymetry)": waterDepths
    };

    if (typeof PortKlangHarbour !== 'undefined') {
      overlayMaps["⚓ Port Klang Buoys & Beacons"] = PortKlangHarbour.createLayer().addTo(this.map);
    }

    L.control.layers(baseMaps, overlayMaps, { position: 'bottomleft' }).addTo(this.map);

    return this.map;
  }
};
