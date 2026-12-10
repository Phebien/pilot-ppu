const PortKlangHarbour = {
  layerGroup: null,

  dms(deg, min, sec = 0) {
    return deg + (min / 60) + (sec / 3600);
  },

  createLayer() {
    this.layerGroup = L.layerGroup();

    const pbgs = [
      {
        name: 'PBG NORTH (03°12.00\'N, 101°13.10\'E)',
        detail: '1 NM North of Pulau Angsa Lt. | VHF Ch 12 | Max Speed 12 kn',
        lat: this.dms(3, 12.00),
        lng: this.dms(101, 13.10),
        radiusM: 600,
        color: '#d29922'
      },
      {
        name: 'PBG SOUTH (02°50.70\'N, 101°15.40\'E)',
        detail: 'NE of South Fairway Buoy | VHF Ch 12 | Max Speed 12 kn',
        lat: this.dms(2, 50.70),
        lng: this.dms(101, 15.40),
        radiusM: 700,
        color: '#d29922'
      }
    ];

    pbgs.forEach(pbg => {
      L.circle([pbg.lat, pbg.lng], {
        radius: pbg.radiusM,
        color: pbg.color,
        weight: 1.5,
        dashArray: '5, 5',
        fillColor: pbg.color,
        fillOpacity: 0.08
      }).bindPopup(`<b>${pbg.name}</b><br><span style="font-size:11px;">${pbg.detail}</span>`).addTo(this.layerGroup);

      L.marker([pbg.lat, pbg.lng], {
        icon: L.divIcon({
          className: '',
          html: `<div style="color:#d29922; font-size:9px; font-weight:700; font-family:monospace; white-space:nowrap; text-shadow:0 0 3px #000;">⚓ ${pbg.name.split(' (')[0]}</div>`,
          iconSize: new L.Point(95, 14),
          iconAnchor: new L.Point(47, 7)
        }),
        interactive: false
      }).addTo(this.layerGroup);
    });

    const buoys = [
      { no: 1,  name: 'Karang',                  lat: this.dms(3, 18, 0),    lng: this.dms(101, 5, 0),     light: 'Q.G',         depth: '5m',    type: 'g',   desc: 'Starboard',              chart: 'MAL540' },
      { no: 2,  name: 'Penyu',                   lat: this.dms(3, 15, 0),    lng: this.dms(101, 10, 0),   light: 'Fl.G.5s',     depth: '10m',   type: 'g',   desc: 'Starboard',              chart: 'MAL540' },
      { no: 3,  name: 'Spoil Ground P.Klang',    lat: this.dms(3, 9.300),    lng: this.dms(101, 14.300),  light: 'Fl.Y.5s',     depth: '11m',   type: 'y',   desc: 'Special Mark',           chart: 'MAL540' },
      { no: 4,  name: 'Port Klang No 1',         lat: this.dms(3, 10, 24),   lng: this.dms(101, 14, 40),  light: 'Fl.G.3s',     depth: '11m',   type: 'g',   desc: 'Starboard',              chart: 'MAL540' },
      { no: 5,  name: 'Port Klang No 2',         lat: this.dms(3, 10, 32),   lng: this.dms(101, 14, 44),  light: 'Fl.R.2s',     depth: '8.5m',  type: 'r',   desc: 'Port',                   chart: 'MAL540' },
      { no: 6,  name: 'Port Klang No 3',         lat: this.dms(3, 9, 33),    lng: this.dms(101, 15, 39),  light: 'Fl.G.6s',     depth: '5.7m',  type: 'g',   desc: 'Starboard',              chart: 'MAL540' },
      { no: 7,  name: 'Port Klang No 4',         lat: this.dms(3, 9, 39),    lng: this.dms(101, 15, 47),  light: 'Fl(2).R.5s',  depth: '11.8m', type: 'r',   desc: 'Port',                   chart: 'MAL540' },
      { no: 8,  name: 'Port Klang No 6',         lat: this.dms(3, 7, 24),    lng: this.dms(101, 17, 57),  light: 'Fl.R.10s',    depth: '10.9m', type: 'r',   desc: 'Port',                   chart: 'MAL540' },
      { no: 9,  name: 'Port Klang No 7',         lat: this.dms(3, 5, 11),    lng: this.dms(101, 19, 18),  light: 'Fl.G.5s',     depth: '10.6m', type: 'g',   desc: 'Starboard',              chart: 'MAL5307' },
      { no: 10, name: 'Port Klang No 8',         lat: this.dms(3, 5, 21),    lng: this.dms(101, 19, 29),  light: 'Fl(4).R.10s', depth: '10.4m', type: 'r',   desc: 'Port',                   chart: 'MAL5307' },
      { no: 11, name: 'Port Klang No 9 (BAKAU)', lat: this.dms(3, 4, 31),    lng: this.dms(101, 19, 52),  light: 'Fl.G.10s',    depth: '10.4m', type: 'g',   desc: 'Starboard',              chart: 'MAL5307' },
      { no: 12, name: 'Port Klang No 10',        lat: this.dms(3, 4, 42),    lng: this.dms(101, 20, 2),   light: 'Fl.R.2s',     depth: '10.8m', type: 'r',   desc: 'Port',                   chart: 'MAL5307' },
      { no: 13, name: 'Port Klang No 11',        lat: this.dms(3, 3, 56),    lng: this.dms(101, 20, 19),  light: 'Fl(3).G.15s', depth: '13m',   type: 'g',   desc: 'Starboard',              chart: 'MAL5307' },
      { no: 14, name: 'Port Klang No 12',        lat: this.dms(3, 4, 2),     lng: this.dms(101, 20, 30),  light: 'Fl(2).R.10s', depth: '16.1m', type: 'r',   desc: 'Port',                   chart: 'MAL5307' },
      { no: 15, name: 'Port Klang No 13',        lat: this.dms(3, 3, 1),     lng: this.dms(101, 20, 46),  light: 'Fl(2).G.5s',  depth: '15.4m', type: 'g',   desc: 'Starboard',              chart: 'MAL5307' },
      { no: 16, name: 'Port Klang No 14',        lat: this.dms(3, 3, 18),    lng: this.dms(101, 20, 58),  light: 'Q.R',         depth: '15.1m', type: 'r',   desc: 'Port',                   chart: 'MAL5307' },
      { no: 17, name: 'Sungai Puloh',            lat: this.dms(3, 3, 11),    lng: this.dms(101, 21, 28),  light: 'Q.G',         depth: '6.1m',  type: 'g',   desc: 'Starboard',              chart: 'MAL5307' },
      { no: 18, name: 'Elbow',                   lat: this.dms(3, 2, 26),    lng: this.dms(101, 20, 59),  light: 'Fl.G.5s',     depth: '10.4m', type: 'g',   desc: 'Starboard',              chart: 'MAL5307' },
      { no: 19, name: 'Tiram',                   lat: this.dms(3, 1, 9),     lng: this.dms(101, 20, 54),  light: 'Fl.G.2s',     depth: '6.7m',  type: 'g',   desc: 'Starboard',              chart: 'MAL5307' },
      { no: 20, name: 'Sinar Jaya Wreck',        lat: this.dms(3, 0, 20),    lng: this.dms(101, 20, 39),  light: 'Fl(3)W.10s',  depth: '10.7m', type: 'c',   desc: 'East Cardinal Mark',     chart: 'MAL5307' },
      { no: 21, name: 'Tail',                    lat: this.dms(3, 0, 24),    lng: this.dms(101, 21, 18),   light: 'Q.W',         depth: '13m',   type: 'c',   desc: 'North Cardinal (BY.HS)', chart: 'MAL5307' },
      { no: 22, name: 'Sungai Agas',             lat: this.dms(2, 59, 45),   lng: this.dms(101, 22, 37),   light: 'Fl(2).R.10s', depth: '6.8m',  type: 'r',   desc: 'Port',                   chart: 'MAL5307' },
      { no: 23, name: 'Tanjung Kubu',            lat: this.dms(3, 0, 3),     lng: this.dms(101, 23, 24),   light: 'Fl.G.5s',     depth: '5.3m',  type: 'g',   desc: 'Starboard',              chart: 'MAL5307' },
      { no: 24, name: 'Sungai Klang No 1',       lat: this.dms(3, 0.172),    lng: this.dms(101, 23.303),   light: 'Fl.R.5s',     depth: '7.9m',  type: 'r',   desc: 'Port',                   chart: 'MAL5307' },
      { no: 25, name: 'Sungai Klang No 2',       lat: this.dms(3, 0, 19.4),  lng: this.dms(101, 23, 24.4), light: 'Fl(2).R.10s', depth: '7.9m',  type: 'r',   desc: 'Port',                   chart: 'MAL5307' },
      { no: 26, name: 'Sungai Klang No 3',       lat: this.dms(3, 0, 25.2),  lng: this.dms(101, 23, 23.4), light: 'Fl(3).R.15s', depth: '5.1m',  type: 'r',   desc: 'Port',                   chart: 'MAL5307' },
      { no: 27, name: 'Sungai Klang No 4',       lat: this.dms(3, 0, 30.3),  lng: this.dms(101, 23, 19.4), light: 'Fl(4).R.20s', depth: '1.1m',  type: 'r',   desc: 'Port',                   chart: 'MAL5307' },
      { no: 28, name: 'Hai Hong Wreck',          lat: this.dms(2, 58, 42),   lng: this.dms(101, 23, 16),   light: 'Unlit',       depth: '6.4m',  type: 'iso', desc: 'Isolated (BRB.HS)',      chart: 'MAL5307' },
      { no: 29, name: 'South Fairway',           lat: this.dms(2, 48.999),   lng: this.dms(101, 14.800),   light: 'L.Fl.10s',    depth: '22m',   type: 'rw',  desc: 'Fairway',                chart: 'MAL5300' },
      { no: 30, name: 'Pintu Gedong',            lat: this.dms(2, 51, 26.04),   lng: this.dms(101, 15, 28.73),   light: 'Fl.G.3s',     depth: '14.6m', type: 'g',   desc: 'Starboard',              chart: 'MAL5300' },
      { no: 31, name: 'Terusan',                 lat: this.dms(2, 51, 29.74),   lng: this.dms(101, 15, 12.05),   light: 'Fl.R.10s',    depth: '12.3m', type: 'r',   desc: 'Port',                   chart: 'MAL5300' },
      { no: 32, name: 'Selat',                   lat: this.dms(2, 52, 35.8),   lng: this.dms(101, 15, 42.6),   light: 'Fl.G.5s',     depth: '10m',   type: 'g',   desc: 'Starboard',              chart: 'MAL5300' },
      { no: 33, name: 'Tengah',                  lat: this.dms(2, 52, 24),   lng: this.dms(101, 15, 21.6),   light: 'Fl(2).R.10s', depth: '10.9m', type: 'r',   desc: 'Port',                   chart: 'MAL5300' },
      { no: 34, name: 'Buas-buas',               lat: this.dms(2, 53, 48),   lng: this.dms(101, 16, 0),    light: 'Q.G',         depth: '10.8m', type: 'g',   desc: 'Starboard',              chart: 'MAL5300' },
      { no: 35, name: 'Tenteram',                lat: this.dms(2, 53, 49.39),   lng: this.dms(101, 15, 37.23),   light: 'Fl(3).R.10s', depth: '7.1m',  type: 'r',   desc: 'Port',                   chart: 'MAL5300' },
      { no: 38, name: 'Kuala Langat 1G',         lat: this.dms(2, 48.000),   lng: this.dms(101, 21.030),   light: 'Fl(3).G.10s', depth: '2m',    type: 'g',   desc: 'Starboard',              chart: 'MAL532' },
      { no: 39, name: 'Kwang Sin Wreck',         lat: this.dms(2, 47, 12),   lng: this.dms(101, 22, 0),    light: 'Fl(2).W.10s', depth: '18m',   type: 'iso', desc: 'Isolated',               chart: 'MAL532' }
    ];

    const styleMap = {
      g:   { color: '#3fb950', symbol: '▲', labelColor: '#3fb950' },
      r:   { color: '#f85149', symbol: '■', labelColor: '#f85149' },
      y:   { color: '#d29922', symbol: '✖', labelColor: '#d29922' },
      c:   { color: '#f0c674', symbol: '◈', labelColor: '#f0c674' },
      iso: { color: '#ff7b72', symbol: '●', labelColor: '#ff7b72' },
      rw:  { color: '#58a6ff', symbol: '◉', labelColor: '#58a6ff' }
    };

    buoys.forEach(b => {
      const st = styleMap[b.type] || styleMap.g;
      const latMin = ((b.lat - Math.floor(b.lat)) * 60).toFixed(3).padStart(6, '0');
      const lngMin = ((b.lng - Math.floor(b.lng)) * 60).toFixed(3).padStart(6, '0');
      const posStr = `0${Math.floor(b.lat)}°${latMin}'N, ${Math.floor(b.lng)}°${lngMin}'E`;
      const shortName = b.name.replace('Port Klang ', 'PK ');

      const icon = L.divIcon({
        className: '',
        html: `<div style="display:flex; align-items:center; gap:3px; pointer-events:auto; cursor:pointer;"><span style="color:${st.color}; font-size:11px; line-height:1; text-shadow:0 0 3px #000;">${st.symbol}</span><span style="color:${st.labelColor}; font-size:8.5px; font-weight:700; font-family:monospace; white-space:nowrap; text-shadow:0 0 3px #000, 0 0 2px #000;">${shortName}</span></div>`,
        iconSize: new L.Point(125, 14),
        iconAnchor: new L.Point(5, 7)
      });

      L.marker([b.lat, b.lng], { icon })
        .bindPopup(`<div style="font-family:monospace; font-size:11px; line-height:1.4;"><b style="color:${st.color};">#${b.no} ${b.name}</b><br><span style="color:#8b949e;">Type:</span> ${b.desc}<br><span style="color:#8b949e;">Light:</span> <b>${b.light}</b> | <span style="color:#8b949e;">Depth:</span> <b>${b.depth}</b><br><span style="color:#8b949e;">WGS-84:</span> ${posStr}<br><span style="color:#8b949e;">Chart:</span> ${b.chart}</div>`)
        .addTo(this.layerGroup);
    });

        // 3. All 11 Beacons from Excel Spreadsheet (Workbook2_SEtZz2.xlsx)
    const beacons = [
      { id: 'F1604.1', name: 'Beacon No 16 Rear',    lat: this.dms(2, 59.039), lng: this.dms(101, 23.589), light: 'Fl.G.4s',    elev: '7.12m', range: '8M',  struct: 'Black/White ▼ VS on concrete pile | 21m from Bcn No 17 Rear' },
      { id: 'F1604',   name: 'Beacon No 17 Front',   lat: this.dms(2, 59.050), lng: this.dms(101, 23.587), light: 'Fl.W.3s',    elev: '6.48m', range: '8M',  struct: 'Black/White ▲ VS on concrete pile | Inline 168° with Bcn No 16' },
      { id: 'F1592.1', name: 'Beacon No 19A Rear',   lat: this.dms(2, 59.666), lng: this.dms(101, 21.755), light: 'Fl.G.2s',    elev: '16m',   range: '11M', struct: 'Black/White ◊ VS on concrete structure | 145m from Bcn 20A Front' },
      { id: 'F1592',   name: 'Beacon No 20A Front',  lat: this.dms(2, 59.739), lng: this.dms(101, 21.721), light: 'Q.W',        elev: '8.7m',  range: '10M', struct: 'Black/White ◊ VS on concrete structure | Inline 153°54\' from Bcn 19A' },
      { id: 'F1594',   name: 'Beacon No 24',         lat: this.dms(3, 0.008),  lng: this.dms(101, 20.322), light: 'Fl.(2)W.10s',elev: '28m',   range: '9M',  struct: 'White lattice tower | AKA Tg Sarang Lang No.24' },
      { id: 'F1606',   name: 'Beacon No 25',         lat: this.dms(2, 58.523), lng: this.dms(101, 18.481), light: 'Fl.(2)R.15s',elev: '7.06m', range: '8M',  struct: 'Red ▀ on white column' },
      { id: 'F1608',   name: 'Beacon No 28',         lat: this.dms(2, 55.173), lng: this.dms(101, 16.580), light: 'Fl.R.4s',    elev: '11m',   range: '5M',  struct: 'Red □ on white column on pile' },
      { id: 'F1595',   name: 'Tanjung Harapan',      lat: this.dms(3, 0.005),  lng: this.dms(101, 21.910), light: 'Fl.R.5s',    elev: '11m',   range: '5M',  struct: 'Red □ on white column on pile' },
      { id: 'F1609',   name: 'Tanjung Mahang Front', lat: this.dms(2, 54.905), lng: this.dms(101, 16.020), light: 'Q.W',        elev: '18m',   range: '10M', struct: 'White ▲ on white lattice tower | 200m from Tg Mahang Rear' },
      { id: 'F1609.1', name: 'Tanjung Mahang Rear',  lat: this.dms(2, 55.016), lng: this.dms(101, 16.043), light: 'ISO.R.4s',   elev: '25m',   range: '8M',  struct: 'White ▼ on white lattice tower | Inline 11° with Tg Mahang Front' },
      { id: 'F1610',   name: 'Tanjung Rhu',          lat: this.dms(2, 50.350), lng: this.dms(101, 17.047), light: 'Fl.W.5s',    elev: '25m',   range: '10M', struct: 'White round tower on piled platform | AKA Tanjung Ru (Pulau Carey)' }
    ];

    beacons.forEach(bcn => {
      const latMin = ((bcn.lat - Math.floor(bcn.lat)) * 60).toFixed(3).padStart(6, '0');
      const lngMin = ((bcn.lng - Math.floor(bcn.lng)) * 60).toFixed(3).padStart(6, '0');
      const posStr = `0${Math.floor(bcn.lat)}°${latMin}'N, ${Math.floor(bcn.lng)}°${lngMin}'E`;
      const shortName = bcn.name.replace('Beacon No ', 'Bcn ').replace('Tanjung ', 'Tg. ');

      const icon = L.divIcon({
        className: '',
        html: `<div style="display:flex; align-items:center; gap:3px; pointer-events:auto; cursor:pointer;"><span style="color:#58a6ff; font-size:11px; line-height:1; text-shadow:0 0 3px #000;">◆</span><span style="color:#79c0ff; font-size:8.5px; font-weight:700; font-family:monospace; white-space:nowrap; text-shadow:0 0 3px #000, 0 0 2px #000;">${shortName}</span></div>`,
        iconSize: new L.Point(125, 14),
        iconAnchor: new L.Point(5, 7)
      });

      L.marker([bcn.lat, bcn.lng], { icon })
        .bindPopup(`<div style="font-family:monospace; font-size:11px; line-height:1.4;"><b style="color:#58a6ff;">[${bcn.id}] ${bcn.name}</b><br><span style="color:#8b949e;">Light:</span> <b>${bcn.light}</b> | <span style="color:#8b949e;">Elev:</span> ${bcn.elev} | <span style="color:#8b949e;">Range:</span> ${bcn.range}<br><span style="color:#8b949e;">WGS-84:</span> ${posStr}<br><span style="color:#e6edf3;">${bcn.struct}</span></div>`)
        .addTo(this.layerGroup);
    });

    return this.layerGroup;
  }
};
