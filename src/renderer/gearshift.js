// Palanca de cambios en patrón H (SVG). Arrastra la perilla por los canales
// o haz click en una marcha. Al asentar una marcha se envía el comando
// /model correspondiente al pty vía IPC — jamás teclas del sistema.
(() => {
  // --- Geometría del patrón H (coordenadas del viewBox 300x300) ---
  const COLS = [75, 150, 225];
  const TOP = 78;
  const MID = 150;
  const BOT = 222;
  const NEUTRAL = { x: 150, y: MID };
  const SLOTS = {
    '1': { x: COLS[0], y: TOP },
    '2': { x: COLS[0], y: BOT },
    '3': { x: COLS[1], y: TOP },
    '4': { x: COLS[1], y: BOT },
    '5': { x: COLS[2], y: TOP },
    'R': { x: COLS[2], y: BOT },
  };
  const ENGAGE_RADIUS = 46; // distancia máxima para "entrar" una marcha al soltar

  const container = document.getElementById('gearshift-container');
  const dashGear = document.getElementById('dash-gear');
  const dashModel = document.getElementById('dash-model');
  const claudeStatus = document.getElementById('claude-status');

  let modelMap = {};
  let currentGear = null; // null = neutral
  let knobPos = { ...NEUTRAL };
  let animating = false;

  // --- Construcción del SVG ---
  const channel = (d) =>
    `<path d="${d}" class="channel-cut" /><path d="${d}" class="channel-inner" />`;

  const channels =
    COLS.map((x) => `M ${x} ${TOP} L ${x} ${BOT}`).map(channel).join('') +
    channel(`M ${COLS[0]} ${MID} L ${COLS[2]} ${MID}`);

  const slotMarkup = Object.entries(SLOTS)
    .map(([key, p]) => {
      const above = p.y === TOP;
      const labelY = above ? p.y - 22 : p.y + 30;
      return `
        <g class="slot" data-gear="${key}">
          <circle class="slot-hit" cx="${p.x}" cy="${p.y}" r="30" />
          <circle class="slot-ring" cx="${p.x}" cy="${p.y}" r="11" />
          <text class="slot-num${key === 'R' ? ' slot-r' : ''}" x="${p.x}" y="${labelY}">${key}</text>
        </g>`;
    })
    .join('');

  container.innerHTML = `
    <svg id="gearshift" viewBox="0 0 300 300" role="application" aria-label="Palanca de cambios de modelo">
      <defs>
        <radialGradient id="knob-grad" cx="0.35" cy="0.3" r="1">
          <stop offset="0%" stop-color="#ffb37a" />
          <stop offset="45%" stop-color="#F97316" />
          <stop offset="100%" stop-color="#a34400" />
        </radialGradient>
        <linearGradient id="plate-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#3a2452" />
          <stop offset="100%" stop-color="#241536" />
        </linearGradient>
        <radialGradient id="boot-grad" cx="0.5" cy="0.4" r="0.8">
          <stop offset="0%" stop-color="#453061" />
          <stop offset="100%" stop-color="#1d1129" />
        </radialGradient>
      </defs>

      <rect x="28" y="36" width="244" height="228" rx="22" class="plate" />
      <rect x="36" y="44" width="228" height="212" rx="17" class="plate-inner" />
      ${[[44, 52], [256, 52], [44, 248], [256, 248]]
        .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4.5" class="screw" />`)
        .join('')}

      ${channels}
      ${slotMarkup}

      <g id="knob-group">
        <ellipse id="knob-boot" cx="150" cy="150" rx="24" ry="14" fill="url(#boot-grad)" />
        <line id="knob-shaft" x1="150" y1="150" x2="150" y2="150" class="shaft" />
        <circle id="knob-shadow" cx="150" cy="150" r="20" class="knob-shadow" />
        <circle id="knob" cx="150" cy="150" r="19" fill="url(#knob-grad)" />
        <text id="knob-label" x="150" y="150" class="knob-text">N</text>
      </g>
    </svg>`;

  const svg = document.getElementById('gearshift');
  const knob = document.getElementById('knob');
  const knobShadow = document.getElementById('knob-shadow');
  const knobLabel = document.getElementById('knob-label');
  const knobBoot = document.getElementById('knob-boot');
  const knobShaft = document.getElementById('knob-shaft');

  function renderKnob() {
    // La "base" de la palanca queda anclada en el neutro más cercano de la
    // columna: da sensación de vara inclinada, como un stick real.
    const baseX = knobPos.x;
    const baseY = MID + (knobPos.y - MID) * 0.25;
    knobBoot.setAttribute('cx', baseX);
    knobBoot.setAttribute('cy', baseY);
    knobShaft.setAttribute('x1', baseX);
    knobShaft.setAttribute('y1', baseY);
    knobShaft.setAttribute('x2', knobPos.x);
    knobShaft.setAttribute('y2', knobPos.y - 6);
    knob.setAttribute('cx', knobPos.x);
    knob.setAttribute('cy', knobPos.y);
    knobShadow.setAttribute('cx', knobPos.x + 2);
    knobShadow.setAttribute('cy', knobPos.y + 3);
    knobLabel.setAttribute('x', knobPos.x);
    knobLabel.setAttribute('y', knobPos.y);
  }

  // --- Restricción a los canales de la H ---
  function projectToChannels(x, y) {
    const clampY = Math.max(TOP, Math.min(BOT, y));
    const clampX = Math.max(COLS[0], Math.min(COLS[2], x));
    const candidates = COLS.map((cx) => ({ x: cx, y: clampY }));
    candidates.push({ x: clampX, y: MID });
    let best = candidates[0];
    let bestDist = Infinity;
    for (const c of candidates) {
      const d = (c.x - x) ** 2 + (c.y - y) ** 2;
      if (d < bestDist) {
        bestDist = d;
        best = c;
      }
    }
    return best;
  }

  function svgPoint(event) {
    const pt = new DOMPoint(event.clientX, event.clientY);
    return pt.matrixTransform(svg.getScreenCTM().inverse());
  }

  // --- Animación por waypoints (siempre siguiendo los canales) ---
  // Cancelable por token: una nueva animación o un drag invalidan la anterior,
  // así un frame perdido nunca deja la palanca bloqueada.
  let animToken = 0;
  function cancelAnimation() {
    animToken += 1;
    animating = false;
  }

  function animateTo(target, done) {
    const token = ++animToken;
    const waypoints = [];
    if (Math.abs(knobPos.x - target.x) > 0.5) {
      if (Math.abs(knobPos.y - MID) > 0.5) waypoints.push({ x: knobPos.x, y: MID });
      waypoints.push({ x: target.x, y: MID });
    }
    waypoints.push({ x: target.x, y: target.y });

    animating = true;
    const SPEED = 0.55; // px por ms
    let i = 0;
    let from = { ...knobPos };
    let segStart = performance.now();
    let segDur = dist(from, waypoints[0]) / SPEED;

    function step(now) {
      if (token !== animToken) return; // otra animación o un drag tomó el control
      const t = segDur === 0 ? 1 : Math.min(1, (now - segStart) / segDur);
      const ease = t * (2 - t); // easeOutQuad
      knobPos = {
        x: from.x + (waypoints[i].x - from.x) * ease,
        y: from.y + (waypoints[i].y - from.y) * ease,
      };
      renderKnob();
      if (t >= 1) {
        i += 1;
        if (i >= waypoints.length) {
          animating = false;
          if (done) done();
          return;
        }
        from = { ...knobPos };
        segStart = now;
        segDur = dist(from, waypoints[i]) / SPEED;
      }
      requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  // --- Estado de marcha ---
  function setDash(gearKey) {
    if (gearKey && modelMap[gearKey]) {
      dashGear.textContent = gearKey;
      dashModel.textContent = modelMap[gearKey].label;
      knobLabel.textContent = gearKey;
    } else {
      dashGear.textContent = 'N';
      dashModel.textContent = 'neutral';
      knobLabel.textContent = 'N';
    }
    svg.querySelectorAll('.slot').forEach((el) => {
      el.classList.toggle('active', el.dataset.gear === gearKey);
    });
    dashGear.classList.toggle('reverse', gearKey === 'R');
  }

  function engage(gearKey) {
    if (currentGear === gearKey) return; // ya estaba puesta: no repetir comando
    currentGear = gearKey;
    setDash(gearKey);
    window.modelShift.shiftGear(gearKey);
    dashGear.classList.remove('flash');
    void dashGear.offsetWidth; // reinicia la animación CSS
    dashGear.classList.add('flash');
    if (window.__modelShiftFocusTerminal) window.__modelShiftFocusTerminal();
  }

  function settleAfterDrag() {
    let nearest = null;
    let nearestDist = Infinity;
    for (const [key, p] of Object.entries(SLOTS)) {
      const d = dist(knobPos, p);
      if (d < nearestDist) {
        nearestDist = d;
        nearest = key;
      }
    }
    if (nearest && nearestDist <= ENGAGE_RADIUS) {
      animateTo(SLOTS[nearest], () => engage(nearest));
    } else {
      currentGear = null;
      setDash(null);
      animateTo(NEUTRAL);
    }
  }

  // --- Drag de la perilla ---
  let dragging = false;
  knob.style.cursor = 'grab';
  knob.addEventListener('pointerdown', (e) => {
    cancelAnimation();
    dragging = true;
    knob.setPointerCapture(e.pointerId);
    knob.style.cursor = 'grabbing';
    e.preventDefault();
  });
  knob.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const p = svgPoint(e);
    knobPos = projectToChannels(p.x, p.y);
    renderKnob();
  });
  const endDrag = (e) => {
    if (!dragging) return;
    dragging = false;
    knob.releasePointerCapture(e.pointerId);
    knob.style.cursor = 'grab';
    settleAfterDrag();
  };
  knob.addEventListener('pointerup', endDrag);
  knob.addEventListener('pointercancel', endDrag);

  // --- Click directo en una marcha ---
  svg.querySelectorAll('.slot').forEach((slotEl) => {
    slotEl.addEventListener('click', () => {
      if (dragging) return;
      const key = slotEl.dataset.gear;
      animateTo(SLOTS[key], () => engage(key));
    });
  });

  // --- Datos iniciales del main process ---
  window.modelShift.getModelMap().then((map) => {
    modelMap = map;
    // Etiquetas de modelo junto a cada marcha (nombre corto bajo el número)
    svg.querySelectorAll('.slot').forEach((slotEl) => {
      const key = slotEl.dataset.gear;
      const p = SLOTS[key];
      const above = p.y === TOP;
      // Nombre del modelo fuera de la placa para que nunca se recorte.
      const label = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      label.setAttribute('class', 'slot-model');
      label.setAttribute('x', p.x);
      label.setAttribute('y', above ? 24 : 284);
      label.textContent = map[key].label;
      slotEl.appendChild(label);
    });
  });

  // Estado de claude para el pie del panel (se resuelve tras la detección).
  setTimeout(() => {
    window.modelShift.isClaudeInstalled().then((installed) => {
      if (installed === false) {
        claudeStatus.textContent = '⚠ Claude Code no detectado — instálalo desde claude.com/code';
        claudeStatus.classList.add('warn');
      } else if (installed === true) {
        claudeStatus.textContent = 'Claude Code detectado ✓';
      }
    });
  }, 2500);

  window.modelShift.onShiftApplied((gearKey, written) => {
    if (!written) {
      claudeStatus.textContent = '⚠ Claude Code no detectado — instálalo desde claude.com/code';
      claudeStatus.classList.add('warn');
    }
  });

  renderKnob();
  setDash(null);
})();
