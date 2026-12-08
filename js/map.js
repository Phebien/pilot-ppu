const PPUMap = {
  instance: null,

  init() {
    this.instance = L.map('map', { zoomControl: false }).setView(
      [PPU_CONFIG.startLat, PPU_CONFIG.startLng],
      PPU_CONFIG.defaultZoom
    );

    const esriHost = 'server.' + 'arcgisonline.com';

    // 1. Base Layer A: Satellite Imagery (Shows real wharves, berths & jetties for L x W docking)
    const satelliteLayer = L.tileLayer(
      'https://' + esriHost + '/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      { attribution: '&copy; Esri Satellite', maxZoom: 19 }
    ).addTo(this.instance);

    // 2. Base Layer B: Nautical / Street Base Map
    const streetLayer = L.tileLayer(
      'https://' + esriHost + '/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
      { attribution: '&copy; Esri', maxZoom: 18 }
    );

    // 3. Base Layer C: Esri Ocean Bathymetry (Best for zoom 1-11 offshore approaches)
    const oceanLayer = L.tileLayer(
      'https://' + esriHost + '/ArcGIS/rest/services/Ocean/World_Ocean_Base/MapServer/tile/{z}/{y}/{x}',
      { attribution: '&copy; Esri Ocean', maxZoom: 11 }
    );

    // 4. Overlay A: GEBCO Depth Contours & Shallow Water Shading
    const gebcoHost = 'www.' + 'gebco.net';
    const gebcoBathymetry = L.tileLayer.wms(
      'https://' + gebcoHost + '/data_and_products/gebco_web_services/web_map_service/mapserv?',
      {
        layers: 'GEBCO_LATEST',
        format: 'image/png',
        transparent: true,
        opacity: 0.4,
        attribution: '&copy; GEBCO Bathymetry'
      }
    ).addTo(this.instance);

    // 5. Overlay B: OpenSeaMap Buoys, Lights, Fairways & TSS Lanes
    const seaHost = 'tiles.' + 'openseamap.org';
    const seamarkLayer = L.tileLayer(
      'https://' + seaHost + '/seamark/{z}/{x}/{y}.png',
      { attribution: '&copy; OpenSeaMap' }
    ).addTo(this.instance);

    // 6. Overlay C: OpenSeaMap Crowdsourced Water Depths
    const depthHost = 'depth.' + 'openseamap.org';
    const seaDepthLayer = L.tileLayer(
      'https://' + depthHost + '/tiles/{z}/{x}/{y}.png',
      { attribution: '&copy; OpenSeaMap Depth', opacity: 0.85 }
    ).addTo(this.instance);

    // 7. Commercial Chart Placeholder (Paste licensed {z}/{x}/{y} URL if subscribed later)
    const commercialChartUrl = 'PASTE_YOUR_COMMERCIAL_TILE_URL_HERE';
    const overlays = {
      'Buoys, Lights & Lanes': seamarkLayer,
      'Bathymetry Depth Shading': gebcoBathymetry,
      'Crowdsourced Soundings': seaDepthLayer
    };

    if (commercialChartUrl !== 'PASTE_YOUR_COMMERCIAL_TILE_URL_HERE' && commercialChartUrl.trim() !== '') {
      overlays['Licensed Nautical Chart'] = L.tileLayer(commercialChartUrl, {
        maxZoom: 18,
        opacity: 0.95
      }).addTo(this.instance);
    }

    // Top-Left Layer Switcher Menu
    L.control.layers(
      {
        'Satellite Berths (Real Wharves)': satelliteLayer,
        'Port & Land Map': streetLayer,
        'Offshore Ocean Base': oceanLayer
      },
      overlays,
      { position: 'topleft' }
    ).addTo(this.instance);

    return this.instance;
  }
};
