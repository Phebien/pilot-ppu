const DockingHUD = {
  visible: false,
  vbwLongKt: null,
  vbwTransKt: null,
  vbwTimestamp: 0,

    toggle() {
    this.visible = !this.visible;
    const hud = document.getElementById('docking-hud');
    const btn = document.getElementById('btn-dock-toggle');
    if (hud) {
      hud.classList.toggle('hidden', !this.visible);
      hud.style.display = this.visible ? 'block' : 'none';
    }
    if (btn) {
      btn.innerText = this.visible ? 'DOCK: ON' : 'DOCK: OFF';
      btn.classList.toggle('active', this.visible);
    }
    if (this.visible) this.update();
  },

  parseVBW(sentence) {
    if (!sentence || !sentence.startsWith('$') || sentence.slice(3, 6) !== 'VBW') return;
    const parts = sentence.split(',');
    if (parts.length < 4) return;
    const longWater = parseFloat(parts[1]);
    const transWater = parseFloat(parts[2]);
    const status = (parts[3] || '').trim();
    if (status === 'A' && !isNaN(longWater)) {
      this.vbwLongKt = longWater;
      this.vbwTransKt = !isNaN(transWater) ? transWater : 0;
      this.vbwTimestamp = Date.now();
    }
  },

  update() {
    if (!this.visible || typeof OwnShip === 'undefined') return;

    const KT_TO_MS = 0.514444;
    const useVBW = this.vbwLongKt !== null && (Date.now() - this.vbwTimestamp) < 5000;

    let longMs = 0;
    let bridgeTransMs = 0;

    if (useVBW) {
      longMs = this.vbwLongKt * KT_TO_MS;
      bridgeTransMs = this.vbwTransKt * KT_TO_MS;
    } else {
      const relRad = ((OwnShip.cog - OwnShip.hdg) * Math.PI) / 180;
      const sogMs = (OwnShip.sog || 0) * KT_TO_MS;
      longMs = sogMs * Math.cos(relRad);
      bridgeTransMs = sogMs * Math.sin(relRad);
    }

    const rotRadSec = ((OwnShip.rot || 0) * Math.PI) / (180 * 60);
    const loa = OwnShip.lengthM || 280;
    const distToStern = (typeof OwnShip.bridgeFromAftM === 'number' && !isNaN(OwnShip.bridgeFromAftM))
      ? OwnShip.bridgeFromAftM
      : loa * 0.25;
    const distToBow = Math.max(0, loa - distToStern);

    const bowMs = bridgeTransMs + rotRadSec * distToBow;
    const aftMs = bridgeTransMs - rotRadSec * distToStern;

    this.renderValues(bowMs, longMs, aftMs);
  },

  renderValues(bowMs, longMs, aftMs) {
    const bowSpdEl = document.getElementById('dock-bow-spd');
    const bowArrEl = document.getElementById('dock-bow-arrow');
    const longSpdEl = document.getElementById('dock-long-spd');
    const longArrEl = document.getElementById('dock-long-arrow');
    const aftSpdEl = document.getElementById('dock-aft-spd');
    const aftArrEl = document.getElementById('dock-aft-arrow');

    if (!bowSpdEl || !longSpdEl || !aftSpdEl) return;

    bowSpdEl.textContent = Math.abs(bowMs).toFixed(2);
    if (bowArrEl) {
      if (bowMs > 0.005) {
        bowArrEl.setAttribute('points', '86,42 94,48 86,54');
        bowArrEl.setAttribute('fill', '#3fb950');
        bowArrEl.setAttribute('opacity', '1');
      } else if (bowMs < -0.005) {
        bowArrEl.setAttribute('points', '24,42 16,48 24,54');
        bowArrEl.setAttribute('fill', '#f85149');
        bowArrEl.setAttribute('opacity', '1');
      } else {
        bowArrEl.setAttribute('opacity', '0.15');
      }
    }

    longSpdEl.textContent = Math.abs(longMs).toFixed(2);
    if (longArrEl) {
      if (longMs > 0.005) {
        longArrEl.setAttribute('points', '55,68 48,78 62,78');
        longArrEl.setAttribute('fill', '#3fb950');
        longArrEl.setAttribute('opacity', '1');
      } else if (longMs < -0.005) {
        longArrEl.setAttribute('points', '55,112 48,102 62,102');
        longArrEl.setAttribute('fill', '#f85149');
        longArrEl.setAttribute('opacity', '1');
      } else {
        longArrEl.setAttribute('opacity', '0.15');
      }
    }

    aftSpdEl.textContent = Math.abs(aftMs).toFixed(2);
    if (aftArrEl) {
      if (aftMs > 0.005) {
        aftArrEl.setAttribute('points', '86,132 94,138 86,144');
        aftArrEl.setAttribute('fill', '#3fb950');
        aftArrEl.setAttribute('opacity', '1');
      } else if (aftMs < -0.005) {
        aftArrEl.setAttribute('points', '24,132 16,138 24,144');
        aftArrEl.setAttribute('fill', '#f85149');
        aftArrEl.setAttribute('opacity', '1');
      } else {
        aftArrEl.setAttribute('opacity', '0.15');
      }
    }
  }
};
