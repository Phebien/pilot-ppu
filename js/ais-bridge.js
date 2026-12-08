  parseNMEA(sentence) {
    // Decode Bridge Gyro Heading ($HEHDT or $GPHDT)
    if (sentence.startsWith('$HEHDT') || sentence.startsWith('$GPHDT')) {
      const parts = sentence.split(',');
      const hdg = parseFloat(parts[1]);
      if (!isNaN(hdg)) {
        OwnShip.hdg = hdg;
        OwnShip.renderGraphics();
      }
      return;
    }

    // Decode Bridge GPS ($GPRMC / $GNRMC)
    if (sentence.startsWith('$GPRMC') || sentence.startsWith('$GNRMC')) {
      const p = sentence.split(',');
      if (p[2] === 'A' && p[3] && p[5]) {
        const latDeg = parseFloat(p[3].slice(0, 2));
        const latMin = parseFloat(p[3].slice(2));
        let lat = latDeg + latMin / 60;
        if (p[4] === 'S') lat = -lat;

        const lngDeg = parseFloat(p[5].slice(0, 3));
        const lngMin = parseFloat(p[5].slice(3));
        let lng = lngDeg + lngMin / 60;
        if (p[6] === 'W') lng = -lng;

        OwnShip.lat = lat;
        OwnShip.lng = lng;
        if (p[7]) OwnShip.sog = parseFloat(p[7]);
        if (p[8]) OwnShip.cog = parseFloat(p[8]);
        OwnShip.renderGraphics();
      }
      return;
    }

    if (!sentence.startsWith('!AIVDM') && !sentence.startsWith('!AIVDO')) return;
