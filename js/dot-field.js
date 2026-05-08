/**
 * DotField — vanilla port of React Bits DotField (canvas + SVG glow).
 * Default colors match app tokens: Fire Orange #ff4d00, Slate / Ink grays.
 */

const TWO_PI = Math.PI * 2;

/**
 * @param {HTMLElement} container
 * @param {Partial<{
 *   dotRadius: number;
 *   dotSpacing: number;
 *   cursorRadius: number;
 *   cursorForce: number;
 *   bulgeOnly: boolean;
 *   bulgeStrength: number;
 *   glowRadius: number;
 *   sparkle: boolean;
 *   waveAmplitude: number;
 *   gradientFrom: string;
 *   gradientTo: string;
 *   glowColor: string;
 * }>} [options]
 * @returns {() => void} teardown
 */
export function mountDotField(container, options = {}) {
  const dotRadius = options.dotRadius ?? 2.25;
  const dotSpacing = options.dotSpacing ?? 15;
  const cursorRadius = options.cursorRadius ?? 500;
  const cursorForce = options.cursorForce ?? 0.1;
  const bulgeOnly = options.bulgeOnly !== false;
  const bulgeStrength = options.bulgeStrength ?? 67;
  const glowRadius = options.glowRadius ?? 160;
  const sparkle = options.sparkle === true;
  const waveAmplitude = options.waveAmplitude ?? 0;
  const gradientFrom =
    options.gradientFrom ?? "rgba(255, 77, 0, 0.16)";
  const gradientTo =
    options.gradientTo ?? "rgba(114, 114, 114, 0.12)";
  const glowColor = options.glowColor ?? "rgba(38, 38, 38, 0.22)";

  container.classList.add("dot-field-container");
  container.innerHTML = "";

  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  Object.assign(canvas.style, {
    position: "absolute",
    inset: "0",
    width: "100%",
    height: "100%",
  });

  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("aria-hidden", "true");
  Object.assign(svg.style, {
    position: "absolute",
    inset: "0",
    width: "100%",
    height: "100%",
    pointerEvents: "none",
  });

  const glowId = `dot-field-glow-${Math.random().toString(36).slice(2, 9)}`;
  const defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
  const radial = document.createElementNS(
    "http://www.w3.org/2000/svg",
    "radialGradient"
  );
  radial.setAttribute("id", glowId);
  const stop0 = document.createElementNS("http://www.w3.org/2000/svg", "stop");
  stop0.setAttribute("offset", "0%");
  stop0.setAttribute("stop-color", glowColor);
  const stop1 = document.createElementNS("http://www.w3.org/2000/svg", "stop");
  stop1.setAttribute("offset", "100%");
  stop1.setAttribute("stop-color", "transparent");
  radial.append(stop0, stop1);
  defs.appendChild(radial);

  const glowCircle = document.createElementNS(
    "http://www.w3.org/2000/svg",
    "circle"
  );
  glowCircle.setAttribute("cx", "-9999");
  glowCircle.setAttribute("cy", "-9999");
  glowCircle.setAttribute("r", String(glowRadius));
  glowCircle.setAttribute("fill", `url(#${glowId})`);
  glowCircle.style.opacity = "0";
  glowCircle.style.willChange = "opacity";

  svg.append(defs, glowCircle);
  container.append(canvas, svg);

  const ctx = canvas.getContext("2d", { alpha: true });
  if (!ctx) {
    return () => {};
  }

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  /** @type {{ ax: number; ay: number; sx: number; sy: number; vx: number; vy: number; x: number; y: number }[]} */
  let dots = [];
  const mouse = {
    x: -9999,
    y: -9999,
    prevX: -9999,
    prevY: -9999,
    speed: 0,
  };
  let rafId = 0;
  const size = { w: 0, h: 0 };
  let glowOpacity = 0;
  let engagement = 0;
  let frameCount = 0;

  const props = {
    dotRadius,
    dotSpacing,
    cursorRadius,
    cursorForce,
    bulgeOnly,
    bulgeStrength,
    sparkle,
    waveAmplitude,
    gradientFrom,
    gradientTo,
  };

  let resizeTimer = 0;

  function buildDots(w, h) {
    const p = props;
    const step = p.dotRadius + p.dotSpacing;
    const cols = Math.floor(w / step);
    const rows = Math.floor(h / step);
    const padX = (w % step) / 2;
    const padY = (h % step) / 2;
    const next = new Array(rows * cols);
    let idx = 0;
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const ax = padX + col * step + step / 2;
        const ay = padY + row * step + step / 2;
        next[idx++] = { ax, ay, sx: ax, sy: ay, vx: 0, vy: 0, x: ax, y: ay };
      }
    }
    dots = next;
  }

  function doResize() {
    const rect = container.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    size.w = w;
    size.h = h;
    if (w > 0 && h > 0) buildDots(w, h);
  }

  function resize() {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(doResize, 100);
  }

  function onMouseMove(e) {
    const rect = container.getBoundingClientRect();
    mouse.x = e.clientX - rect.left;
    mouse.y = e.clientY - rect.top;
  }

  function updateMouseSpeed() {
    const dx = mouse.prevX - mouse.x;
    const dy = mouse.prevY - mouse.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    mouse.speed += (dist - mouse.speed) * 0.5;
    if (mouse.speed < 0.001) mouse.speed = 0;
    mouse.prevX = mouse.x;
    mouse.prevY = mouse.y;
  }

  const speedInterval = window.setInterval(updateMouseSpeed, 20);

  function tick() {
    frameCount++;
    const len = dots.length;
    const m = mouse;
    const { w, h } = size;
    const p = props;
    const t = frameCount * 0.02;

    const targetEngagement = Math.min(m.speed / 5, 1);
    engagement += (targetEngagement - engagement) * 0.06;
    if (engagement < 0.001) engagement = 0;
    const eng = engagement;

    glowOpacity += (eng - glowOpacity) * 0.08;
    glowCircle.setAttribute("cx", String(m.x));
    glowCircle.setAttribute("cy", String(m.y));
    glowCircle.style.opacity = String(glowOpacity);

    ctx.clearRect(0, 0, w, h);

    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, p.gradientFrom);
    grad.addColorStop(1, p.gradientTo);
    ctx.fillStyle = grad;

    const cr = p.cursorRadius;
    const crSq = cr * cr;
    const rad = p.dotRadius / 2;
    const isBulge = p.bulgeOnly;

    ctx.beginPath();

    for (let i = 0; i < len; i++) {
      const d = dots[i];
      const dx = m.x - d.ax;
      const dy = m.y - d.ay;
      const distSq = dx * dx + dy * dy;

      if (distSq < crSq && eng > 0.01) {
        const dist = Math.sqrt(distSq);
        if (isBulge) {
          const tt = 1 - dist / cr;
          const push = tt * tt * p.bulgeStrength * eng;
          const angle = Math.atan2(dy, dx);
          d.sx += (d.ax - Math.cos(angle) * push - d.sx) * 0.15;
          d.sy += (d.ay - Math.sin(angle) * push - d.sy) * 0.15;
        } else {
          const angle = Math.atan2(dy, dx);
          const move = (500 / dist) * (m.speed * p.cursorForce);
          d.vx += Math.cos(angle) * -move;
          d.vy += Math.sin(angle) * -move;
        }
      } else if (isBulge) {
        d.sx += (d.ax - d.sx) * 0.1;
        d.sy += (d.ay - d.sy) * 0.1;
      }

      if (!isBulge) {
        d.vx *= 0.9;
        d.vy *= 0.9;
        d.x = d.ax + d.vx;
        d.y = d.ay + d.vy;
        d.sx += (d.x - d.sx) * 0.1;
        d.sy += (d.y - d.sy) * 0.1;
      }

      let drawX = d.sx;
      let drawY = d.sy;
      if (p.waveAmplitude > 0) {
        drawY += Math.sin(d.ax * 0.03 + t) * p.waveAmplitude;
        drawX += Math.cos(d.ay * 0.03 + t * 0.7) * p.waveAmplitude * 0.5;
      }

      if (p.sparkle) {
        const hash = ((i * 2654435761) ^ (frameCount >> 3)) >>> 0;
        if (hash % 100 < 3) {
          ctx.moveTo(drawX + rad * 1.8, drawY);
          ctx.arc(drawX, drawY, rad * 1.8, 0, TWO_PI);
        } else {
          ctx.moveTo(drawX + rad, drawY);
          ctx.arc(drawX, drawY, rad, 0, TWO_PI);
        }
      } else {
        ctx.moveTo(drawX + rad, drawY);
        ctx.arc(drawX, drawY, rad, 0, TWO_PI);
      }
    }

    ctx.fill();
    rafId = window.requestAnimationFrame(tick);
  }

  doResize();
  window.addEventListener("resize", resize, { passive: true });
  window.addEventListener("mousemove", onMouseMove, { passive: true });
  rafId = window.requestAnimationFrame(tick);

  return () => {
    window.cancelAnimationFrame(rafId);
    window.clearInterval(speedInterval);
    window.clearTimeout(resizeTimer);
    window.removeEventListener("resize", resize);
    window.removeEventListener("mousemove", onMouseMove);
    container.innerHTML = "";
    container.classList.remove("dot-field-container");
  };
}
