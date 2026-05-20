/**
 * Dashboard welcome hero — particle runner only (from runn.html prototype).
 * Decorative only; no grid; pauses off-screen; respects prefers-reduced-motion.
 */

const SVG_NS = "http://www.w3.org/2000/svg";

/** @typedef {{ color: string, weight: number }} WeightedColor */

/** @type {WeightedColor[]} */
const FRONT_COLOR_POOL = [
  { color: "#ff4d00", weight: 0.26 },
  { color: "#ff6b1f", weight: 0.14 },
  { color: "#e65320", weight: 0.1 },
  { color: "#fc9a6a", weight: 0.2 },
  { color: "#f4a574", weight: 0.12 },
  { color: "#ec7a45", weight: 0.1 },
  { color: "#febec2", weight: 0.05 },
  { color: "#ffb347", weight: 0.03 }
];

/** @type {WeightedColor[]} */
const BACK_COLOR_POOL = [
  { color: "#fcddcc", weight: 0.28 },
  { color: "#f9dbd3", weight: 0.24 },
  { color: "#fce8de", weight: 0.18 },
  { color: "#f5d0c4", weight: 0.14 },
  { color: "#fec9b8", weight: 0.1 },
  { color: "#f8e6dc", weight: 0.06 }
];

/** @type {WeightedColor[]} */
const ACCENT_COLOR_POOL = [
  { color: "#262626", weight: 0.55 },
  { color: "#4a3530", weight: 0.25 },
  { color: "#727272", weight: 0.2 }
];

/**
 * @param {WeightedColor[]} pool
 * @returns {string}
 */
function pickWeightedColor(pool) {
  let roll = Math.random();
  for (const entry of pool) {
    roll -= entry.weight;
    if (roll <= 0) return entry.color;
  }
  return pool[pool.length - 1].color;
}

const DEFAULTS = {
  particleCount: 850,
  centerX: 465,
  centerY: 335,
  scale: 1.72,
  colorsFront: FRONT_COLOR_POOL,
  colorsBack: BACK_COLOR_POOL,
  accentColors: ACCENT_COLOR_POOL,
  accentChance: 0.028
};

/**
 * @param {SVGElement} svg
 * @param {Partial<typeof DEFAULTS>} [options]
 * @returns {{ destroy: () => void }}
 */
export function mountHeroParticleRunner(svg, options = {}) {
  const cfg = { ...DEFAULTS, ...options };
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  function assignParticleColor(p) {
    if (Math.random() < cfg.accentChance) {
      p.color = pickWeightedColor(cfg.accentColors);
      p.isAccent = true;
      return;
    }
    p.isAccent = false;
    p.color = pickWeightedColor(p.layer === "front" ? cfg.colorsFront : cfg.colorsBack);
  }

  let particleGroup = svg.querySelector("[data-runner-particles]");
  if (!particleGroup) {
    particleGroup = document.createElementNS(SVG_NS, "g");
    particleGroup.setAttribute("data-runner-particles", "");
    svg.appendChild(particleGroup);
  }

  const particles = [];
  for (let i = 0; i < cfg.particleCount; i++) {
    const rect = document.createElementNS(SVG_NS, "rect");
    rect.setAttribute("width", String(Math.random() * 1.8 + 1));
    rect.setAttribute("height", String(Math.random() * 1.8 + 1));
    particleGroup.appendChild(rect);
    particles.push({
      element: rect,
      layer: "front",
      color: "#fff",
      isAccent: false,
      x: cfg.centerX,
      y: cfg.centerY,
      vx: 0,
      vy: 0,
      life: Math.random(),
      speed: 0.012 + Math.random() * 0.018
    });
  }

  let time = 0;
  let frameId = 0;
  let running = false;

  function calculateLeg(t, hipX, hipY, isFront) {
    const hipAngle = Math.sin(t) * 0.55 + 0.05;
    const kneePhase = isFront ? 0.75 : 0.85;
    const kneeAngle = Math.sin(t + kneePhase) * 0.6 + 0.75;

    const kneeX = hipX + Math.sin(hipAngle) * 48 * cfg.scale;
    const kneeY = hipY + Math.cos(hipAngle) * 48 * cfg.scale;

    const ankleX = kneeX + Math.sin(hipAngle - kneeAngle) * 44 * cfg.scale;
    const ankleY = kneeY + Math.cos(hipAngle - kneeAngle) * 44 * cfg.scale;

    return { knee: { x: kneeX, y: kneeY }, ankle: { x: ankleX, y: ankleY } };
  }

  function calculateArm(t, chestX, chestY) {
    const shoulderAngle = Math.sin(t) * 0.55 - 0.15;
    const elbowAngle = Math.sin(t + 0.4) * 0.45 + 0.65;

    const elbowX = chestX + Math.sin(shoulderAngle) * 36 * cfg.scale;
    const elbowY = chestY + Math.cos(shoulderAngle) * 36 * cfg.scale;

    const wristX = elbowX + Math.sin(shoulderAngle + elbowAngle) * 32 * cfg.scale;
    const wristY = elbowY + Math.cos(shoulderAngle + elbowAngle) * 32 * cfg.scale;

    return { elbow: { x: elbowX, y: elbowY }, wrist: { x: wristX, y: wristY } };
  }

  function buildSegments(t) {
    const hipX = cfg.centerX;
    const hipY = cfg.centerY;

    const chestX = hipX + 26 * cfg.scale + Math.sin(t * 2) * 1.5 * cfg.scale;
    const chestY = hipY - 62 * cfg.scale;

    const headX = chestX + 10 * cfg.scale;
    const headY = chestY - 25 * cfg.scale;

    const legFront = calculateLeg(t, hipX, hipY, true);
    const legBack = calculateLeg(t + Math.PI, hipX, hipY, false);
    const armFront = calculateArm(t + Math.PI, chestX, chestY);
    const armBack = calculateArm(t, chestX, chestY);

    return [
      { layer: "front", type: "head", p1: { x: headX, y: headY }, p2: null, weight: 13 },
      {
        layer: "front",
        type: "bone",
        p1: { x: headX, y: headY },
        p2: { x: chestX, y: chestY },
        weight: 3
      },
      {
        layer: "front",
        type: "bone",
        p1: { x: chestX, y: chestY },
        p2: { x: hipX, y: hipY },
        weight: 8.5
      },
      {
        layer: "front",
        type: "bone",
        p1: { x: hipX, y: hipY },
        p2: legFront.knee,
        weight: 6.5
      },
      {
        layer: "front",
        type: "bone",
        p1: legFront.knee,
        p2: legFront.ankle,
        weight: 4.5
      },
      {
        layer: "front",
        type: "bone",
        p1: { x: chestX, y: chestY },
        p2: armFront.elbow,
        weight: 3.2
      },
      {
        layer: "front",
        type: "bone",
        p1: armFront.elbow,
        p2: armFront.wrist,
        weight: 2
      },
      {
        layer: "back",
        type: "bone",
        p1: { x: hipX, y: hipY },
        p2: legBack.knee,
        weight: 5.5
      },
      {
        layer: "back",
        type: "bone",
        p1: legBack.knee,
        p2: legBack.ankle,
        weight: 3.8
      },
      {
        layer: "back",
        type: "bone",
        p1: { x: chestX, y: chestY },
        p2: armBack.elbow,
        weight: 2.5
      },
      {
        layer: "back",
        type: "bone",
        p1: armBack.elbow,
        p2: armBack.wrist,
        weight: 1.5
      }
    ];
  }

  function tick() {
    if (!running) return;

    time += 0.024;
    const segments = buildSegments(time);

    particles.forEach((p) => {
      p.life -= p.speed;

      if (p.life <= 0) {
        p.life = 1;

        const seg = segments[Math.floor(Math.random() * segments.length)];
        p.layer = seg.layer;
        assignParticleColor(p);

        if (seg.type === "head") {
          const angle = Math.random() * Math.PI * 2;
          const radius = Math.random() * seg.weight * cfg.scale * 0.45;
          p.x = seg.p1.x + Math.cos(angle) * radius;
          p.y = seg.p1.y + Math.sin(angle) * radius;
        } else if (seg.p2) {
          const tSeg = Math.random();
          const baseX = seg.p1.x + (seg.p2.x - seg.p1.x) * tSeg;
          const baseY = seg.p1.y + (seg.p2.y - seg.p1.y) * tSeg;

          p.x = baseX + (Math.random() - 0.5) * seg.weight * cfg.scale * 0.38;
          p.y = baseY + (Math.random() - 0.5) * seg.weight * cfg.scale * 0.38;
        }

        p.vx = -0.4 - Math.random();
        p.vy = (Math.random() - 0.5) * 0.1;
      } else {
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.97;
      }

      let displayX = p.x;
      let displayY = p.y;

      if (Math.random() < 0.015) {
        if (p.isAccent) displayX += 4;
        else displayX -= 2;
      }
      if (Math.random() < 0.004) {
        displayX = Math.round(displayX / 8) * 8;
        displayY = Math.round(displayY / 4) * 4;
      }

      p.element.setAttribute("x", String(displayX));
      p.element.setAttribute("y", String(displayY));
      p.element.setAttribute("fill", p.color);

      const baseOpacity = p.layer === "front" ? 0.95 : 0.6;
      p.element.setAttribute("opacity", String(Math.pow(p.life, 1.2) * baseOpacity));
    });

    frameId = requestAnimationFrame(tick);
  }

  function paintStaticFrame() {
    const segments = buildSegments(0);
    particles.forEach((p) => {
      const seg = segments[Math.floor(Math.random() * segments.length)];
      p.layer = seg.layer;
      assignParticleColor(p);

      if (seg.type === "head") {
        const angle = Math.random() * Math.PI * 2;
        const radius = Math.random() * seg.weight * cfg.scale * 0.45;
        p.x = seg.p1.x + Math.cos(angle) * radius;
        p.y = seg.p1.y + Math.sin(angle) * radius;
      } else if (seg.p2) {
        const tSeg = Math.random();
        p.x =
          seg.p1.x +
          (seg.p2.x - seg.p1.x) * tSeg +
          (Math.random() - 0.5) * seg.weight * cfg.scale * 0.38;
        p.y =
          seg.p1.y +
          (seg.p2.y - seg.p1.y) * tSeg +
          (Math.random() - 0.5) * seg.weight * cfg.scale * 0.38;
      }

      p.element.setAttribute("x", String(p.x));
      p.element.setAttribute("y", String(p.y));
      p.element.setAttribute("fill", p.color);
      p.element.setAttribute(
        "opacity",
        String((p.layer === "front" ? 0.85 : 0.55) * (0.4 + Math.random() * 0.6))
      );
    });
  }

  function start() {
    if (running) return;
    running = true;
    if (reducedMotion.matches) {
      paintStaticFrame();
      return;
    }
    frameId = requestAnimationFrame(tick);
  }

  function stop() {
    running = false;
    if (frameId) {
      cancelAnimationFrame(frameId);
      frameId = 0;
    }
  }

  const observeTarget = svg.closest(".dashboard-welcome-illustration") || svg;
  const observer = new IntersectionObserver(
    ([entry]) => {
      if (entry.isIntersecting) start();
      else stop();
    },
    { root: null, threshold: 0.12 }
  );
  observer.observe(observeTarget);

  const onMotionChange = () => {
    stop();
    if (reducedMotion.matches) {
      paintStaticFrame();
      return;
    }
    const rect = observeTarget.getBoundingClientRect();
    const inView =
      rect.bottom > 0 &&
      rect.top < window.innerHeight &&
      rect.right > 0 &&
      rect.left < window.innerWidth;
    if (inView) start();
  };
  reducedMotion.addEventListener("change", onMotionChange);

  if (observeTarget.getBoundingClientRect().height > 0) start();

  return {
    destroy() {
      stop();
      observer.disconnect();
      reducedMotion.removeEventListener("change", onMotionChange);
      particleGroup.replaceChildren();
    }
  };
}
