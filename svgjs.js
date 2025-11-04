document.addEventListener("DOMContentLoaded", () => {

    /* -------------------- ADJUSTABLE SETTINGS -------------------- */
    const SETTINGS = {
        VIEW_SIZE: 1000,
        STAR_COUNT: 8000,
        LAYERS: 4,
        SPEEDS: [
            0.00001,
            0.00002,
            0.00004,
            0.00006
        ],
        COLORS: [
            "#ffffff",
            "#fff9f0",
            "#f0f6ff",
            "#f5f9ff"
        ],
        OPACITIES: [
            0.80,
            0.70,
            0.60,
            0.50,
            0.40,
            0.30,
            0.20,
            0.10],
        SIZES: [
            0.4,
            0.6,
            0.8,
            1
        ],
        PULSE: {
            ENABLED: true,
            MIN_PCT: 46,
            MAX_PCT: 52,
            PERIOD_MS: 9000
        },
        SUCTION: {
            ENABLED: true,
            INTERVAL_MS: 1000,
            DURATION_MS: 4000,
            GROWTH_SCALE: 2
        },
        FLASH: {
            ENABLED: true,
            DURATION_MS: 100,
            MAX_RADIUS: 3,
            OPACITY: 1,
            COLOR: "#ffffff"
        },
        TWINKLE: {
            ENABLED: true,
            AMP: 0.5,
            SPEED_MIN: 0.1,
            SPEED_MAX: 0.9,
            UPDATE_EVERY_MS: 100
        }
    };
    /* ------------------------------------------------------------- */

     // Perf knobs (kept outside SETTINGS to preserve your exact config)
  const POSITION_UPDATE_MS = 32; // ~30fps reflow
  const HOLE_EPSILON = 0.2;      // px change needed to reflow

  const svg = document.getElementById("starfield");
  if (!svg) return;

  const CENTER = SETTINGS.VIEW_SIZE / 2;
  const MAX_R  = Math.hypot(CENTER, CENTER);

  const MIN_HOLE_R = (SETTINGS.PULSE.MIN_PCT / 100) * CENTER;
  const MAX_HOLE_R = (SETTINGS.PULSE.MAX_PCT / 100) * CENTER;

  svg.setAttribute("viewBox", `0 0 ${SETTINGS.VIEW_SIZE} ${SETTINGS.VIEW_SIZE}`);
  svg.setAttribute("preserveAspectRatio", "xMidYMid slice");

  const starsPerLayer = Math.floor(SETTINGS.STAR_COUNT / SETTINGS.LAYERS);
  const layers = [];

  const rand = (a, b) => a + Math.random() * (b - a);
  const toDeg = r => r * 57.2958;
  const easeOutCubic = t => 1 - Math.pow(1 - t, 3);
  const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;

  // Build layers; store star params; use baseVal for hot-path writes
  for (let l = 0; l < SETTINGS.LAYERS; l++) {
    const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
    const frag = document.createDocumentFragment();
    const nodes = new Array(starsPerLayer);

    for (let i = 0; i < starsPerLayer; i++) {
      const u  = Math.random();
      const th = Math.random() * Math.PI * 2;

      const r0 = Math.sqrt(u * (MAX_R*MAX_R - MAX_HOLE_R*MAX_HOLE_R) + MAX_HOLE_R*MAX_HOLE_R);
      const x0 = CENTER + Math.cos(th) * r0;
      const y0 = CENTER + Math.sin(th) * r0;

      const opIndex = i % SETTINGS.OPACITIES.length;
      const colIndex = Math.floor((i / starsPerLayer) * SETTINGS.COLORS.length);
      const sizeIndex = i % SETTINGS.SIZES.length;

      const baseOpacity = SETTINGS.OPACITIES[opIndex];
      const baseRadius  = SETTINGS.SIZES[sizeIndex];
      const color       = SETTINGS.COLORS[colIndex];

      // per-star twinkle params
      const twPhase = Math.random() * Math.PI * 2;
      const twFreq  = rand(SETTINGS.TWINKLE.SPEED_MIN, SETTINGS.TWINKLE.SPEED_MAX);

      const c = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      c.cx.baseVal.value = x0;
      c.cy.baseVal.value = y0;
      c.r.baseVal.value  = baseRadius;
      c.setAttribute("fill", color);
      c.setAttribute("opacity", baseOpacity);

      nodes[i] = { el: c, u, th, baseOpacity, baseRadius, twPhase, twFreq };
      frag.appendChild(c);
    }

    g.appendChild(frag);
    svg.appendChild(g);
    layers.push({ g, nodes });
  }

  // Animation state
  const angles = new Float32Array(SETTINGS.LAYERS);
  let last = performance.now();

  // Throttles
  let lastPosUpdate = last;
  let lastTwinkleUpdate = last;
  let lastHoleR = MAX_HOLE_R;

  // Suction (one active)
  let suction = null; // { nodeRef, sx, sy, sr, startTime }
  let nextSuctionAt = last + (SETTINGS.SUCTION.ENABLED ? SETTINGS.SUCTION.INTERVAL_MS : Infinity);

  function currentHoleR(now) {
    if (!SETTINGS.PULSE.ENABLED) return MAX_HOLE_R;
    const phase = (now % SETTINGS.PULSE.PERIOD_MS) / SETTINGS.PULSE.PERIOD_MS;
    const k = (1 - Math.cos(phase * 2 * Math.PI)) * 0.5;
    return MIN_HOLE_R + (MAX_HOLE_R - MIN_HOLE_R) * k;
  }

  function animate(now) {
    const dt = now - last;
    last = now;

    const holeR = currentHoleR(now);
    const holeR2 = holeR * holeR;
    const maxR2  = MAX_R * MAX_R;

    // Start suction if due and none active (force opacity 1 on sucked star)
    if (SETTINGS.SUCTION.ENABLED && !suction && now >= nextSuctionAt) {
      const L = layers[Math.floor(Math.random() * layers.length)];
      const n = L.nodes[Math.floor(Math.random() * L.nodes.length)];
      suction = {
        nodeRef: n,
        sx: n.el.cx.baseVal.value,
        sy: n.el.cy.baseVal.value,
        sr: n.baseRadius,
        startTime: now
      };
      n.el.setAttribute("opacity", "1"); // full brightness while being sucked
      nextSuctionAt = now + SETTINGS.SUCTION.INTERVAL_MS;
    }

    // Reflow positions (pulse) at throttled cadence or if radius changed enough
    const needPosUpdate =
      (now - lastPosUpdate) >= POSITION_UPDATE_MS ||
      Math.abs(holeR - lastHoleR) >= HOLE_EPSILON;

    if (needPosUpdate) {
      lastPosUpdate = now;
      lastHoleR = holeR;

      for (let li = 0; li < SETTINGS.LAYERS; li++) {
        const L = layers[li];
        for (const node of L.nodes) {
          if (suction && node === suction.nodeRef) continue; // suction star handled below
          const r = Math.sqrt(node.u * (maxR2 - holeR2) + holeR2);
          node.el.cx.baseVal.value = CENTER + Math.cos(node.th) * r;
          node.el.cy.baseVal.value = CENTER + Math.sin(node.th) * r;
          // radius & opacity unchanged here for perf
        }
      }
    }

    // Rotate layers every frame (cheap transform)
    for (let li = 0; li < SETTINGS.LAYERS; li++) {
      angles[li] += SETTINGS.SPEEDS[li % SETTINGS.SPEEDS.length] * dt;
      layers[li].g.setAttribute("transform", `rotate(${toDeg(angles[li])},${CENTER},${CENTER})`);
    }

    // Advance suction: grow → pop → respawn; restore base opacity on respawn
    if (suction) {
      const t = (now - suction.startTime) / SETTINGS.SUCTION.DURATION_MS;
      const n = suction.nodeRef;

      if (t >= 1) {
        if (SETTINGS.FLASH.ENABLED) popFlash(svg, CENTER, CENTER, SETTINGS.FLASH);

        // respawn with new (u, th) at current annulus
        n.u  = Math.random();
        n.th = Math.random() * Math.PI * 2;
        const r = Math.sqrt(n.u * (maxR2 - holeR2) + holeR2);
        n.el.cx.baseVal.value = CENTER + Math.cos(n.th) * r;
        n.el.cy.baseVal.value = CENTER + Math.sin(n.th) * r;
        n.el.r.baseVal.value  = n.baseRadius;
        n.el.setAttribute("opacity", n.baseOpacity); // restore normal brightness

        suction = null;
      } else {
        const e = easeOutCubic(t);
        n.el.cx.baseVal.value = suction.sx + (CENTER - suction.sx) * e;
        n.el.cy.baseVal.value = suction.sy + (CENTER - suction.sy) * e;
        const grow = 1 + (SETTINGS.SUCTION.GROWTH_SCALE - 1) * e;
        n.el.r.baseVal.value = n.baseRadius * grow;
      }
    }

    // Twinkle (throttled)
    if (SETTINGS.TWINKLE.ENABLED && (now - lastTwinkleUpdate) >= SETTINGS.TWINKLE.UPDATE_EVERY_MS) {
      lastTwinkleUpdate = now;
      const tSec = now * 0.001;

      for (let li = 0; li < SETTINGS.LAYERS; li++) {
        const L = layers[li];
        for (const node of L.nodes) {
          if (suction && node === suction.nodeRef) continue; // keep suction star at 1.0
          const factor =
            1 - SETTINGS.TWINKLE.AMP * 0.5 +
            SETTINGS.TWINKLE.AMP * 0.5 * Math.sin(2 * Math.PI * node.twFreq * tSec + node.twPhase);
          const o = clamp01(node.baseOpacity * factor);
          node.el.setAttribute("opacity", o.toFixed(3));
        }
      }
    }

    requestAnimationFrame(animate);
  }

  requestAnimationFrame(animate);

  // Center pop flash helper
  function popFlash(svgRoot, cx, cy, conf) {
    const dot = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    dot.cx.baseVal.value = cx;
    dot.cy.baseVal.value = cy;
    dot.r.baseVal.value  = 0.1;
    dot.setAttribute("fill", conf.COLOR);
    dot.setAttribute("opacity", conf.OPACITY);
    svgRoot.appendChild(dot);

    const start = performance.now();
    function step(now) {
      const t = (now - start) / conf.DURATION_MS;
      if (t >= 1) {
        svgRoot.removeChild(dot);
        return;
      }
      const e = easeOutCubic(t);
      dot.r.baseVal.value = 0.1 + conf.MAX_RADIUS * e;
      dot.setAttribute("opacity", (conf.OPACITY * (1 - e)).toFixed(3));
      requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }
});