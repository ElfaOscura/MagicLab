// Partículas mágicas ambientales + estela del cursor en capa superior (azul, morado, esmeralda y fucsia)
const PALETTE = [
  "#c4b5fd", // lavanda
  "#a855f7", // morado vibrante
  "#60a5fa", // azul místico
  "#38bdf8", // cian celeste
  "#10b981", // verde esmeralda
  "#34d399", // esmeralda luminoso
  "#ec4899", // fucsia vibrante
  "#f472b6", // destello fucsia
];

function makeSprites() {
  const sprites = {};
  for (const color of PALETTE) {
    const dot = document.createElement("canvas");
    dot.width = dot.height = 32;
    let g = dot.getContext("2d");
    let grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    grad.addColorStop(0, "#fff");
    grad.addColorStop(0.22, color);
    grad.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 32, 32);

    const star = document.createElement("canvas");
    star.width = star.height = 48;
    g = star.getContext("2d");
    g.translate(24, 24);
    grad = g.createRadialGradient(0, 0, 0, 0, 0, 14);
    grad.addColorStop(0, "rgba(255,255,255,.95)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = grad;
    g.fillRect(-24, -24, 48, 48);
    g.fillStyle = color;
    g.shadowColor = color;
    g.shadowBlur = 8;
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const r = i % 2 ? 3 : 19;
      const a = (Math.PI / 4) * i - Math.PI / 2;
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    g.closePath();
    g.fill();
    sprites[color] = { dot, star };
  }
  return sprites;
}

export function createParticles(bgCanvas, trailCanvas = null) {
  const bgCtx = bgCanvas.getContext("2d");
  const trailCtx = trailCanvas ? trailCanvas.getContext("2d") : bgCtx;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const sprites = makeSprites();

  let w = 0, h = 0, dpr = 1, raf = 0, last = 0, enabled = true;
  let ambient = [];
  let trail = [];
  const MAX_TRAIL = 26;

  const rand = (a, b) => a + Math.random() * (b - a);
  const spawn = (fromBottom = false, isTrail = false) => {
    const star = isTrail ? Math.random() < 0.45 : Math.random() < 0.32;
    const color = PALETTE[(Math.random() * PALETTE.length) | 0];
    return {
      x: rand(0, w),
      y: fromBottom ? h + 10 : rand(0, h),
      star,
      color,
      size: star ? rand(7, 15) : rand(4, 10),
      vx: rand(-6, 6),
      vy: -rand(4, 14),
      phase: rand(0, Math.PI * 2),
      speed: rand(0.6, 1.8),
      base: rand(0.4, 0.92),
      rot: rand(0, Math.PI),
      spin: star ? rand(-0.5, 0.5) : 0,
      life: Infinity,
      maxLife: 1,
    };
  };

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    w = innerWidth;
    h = innerHeight;
    bgCanvas.width = Math.round(w * dpr);
    bgCanvas.height = Math.round(h * dpr);
    if (trailCanvas) {
      trailCanvas.width = Math.round(w * dpr);
      trailCanvas.height = Math.round(h * dpr);
    }
    const target = Math.max(18, Math.min(55, Math.round((w * h) / 26000)));
    ambient = Array.from({ length: target }, () => spawn(false, false));
  }

  function renderParticle(ctx, p, t) {
    const pulse = 0.55 + 0.45 * Math.sin((t / 1000) * p.speed + p.phase);
    let alpha = p.base * pulse;
    if (p.life !== Infinity) {
      alpha *= Math.max(0, Math.min(1, p.life / p.maxLife));
    }
    const img = sprites[p.color][p.star ? "star" : "dot"];
    const s = p.size * (p.star ? 2.2 : 1.8);
    ctx.globalAlpha = Math.max(0, alpha);
    if (p.star && p.rot) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.drawImage(img, -s / 2, -s / 2, s, s);
      ctx.restore();
    } else {
      ctx.drawImage(img, p.x - s / 2, p.y - s / 2, s, s);
    }
  }

  function draw(t) {
    const dt = Math.min((t - last) / 1000 || 0.016, 0.05);
    last = t;

    // 1. Partículas ambientales de fondo
    bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    bgCtx.clearRect(0, 0, w, h);
    for (const p of ambient) {
      p.x += (p.vx + Math.sin(t / 1800 + p.phase) * 5) * dt;
      p.y += p.vy * dt;
      p.rot += p.spin * dt;
      if (p.y < -20) Object.assign(p, spawn(true, false));
      if (p.x < -20) p.x = w + 10;
      else if (p.x > w + 20) p.x = -10;
      renderParticle(bgCtx, p, t);
    }
    bgCtx.globalAlpha = 1;

    // 2. Estela del cursor en la capa superior (encima de paneles y modales)
    if (trailCanvas) {
      trailCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      trailCtx.clearRect(0, 0, w, h);
    }
    for (let i = trail.length - 1; i >= 0; i--) {
      const p = trail[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.spin * dt;
      p.life -= dt;
      if (p.life <= 0) {
        trail.splice(i, 1);
        continue;
      }
      renderParticle(trailCtx, p, t);
    }
    if (trailCanvas) trailCtx.globalAlpha = 1;

    raf = requestAnimationFrame(draw);
  }

  const running = () => enabled && !document.hidden && !reduce.matches;
  function sync() {
    cancelAnimationFrame(raf);
    raf = 0;
    if (running()) {
      last = performance.now();
      raf = requestAnimationFrame(draw);
    } else {
      bgCtx.setTransform(1, 0, 0, 1, 0, 0);
      bgCtx.clearRect(0, 0, bgCanvas.width, bgCanvas.height);
      if (trailCanvas) {
        trailCtx.setTransform(1, 0, 0, 1, 0, 0);
        trailCtx.clearRect(0, 0, trailCanvas.width, trailCanvas.height);
      }
    }
  }

  let lastTrail = 0;
  window.addEventListener(
    "pointermove",
    (e) => {
      if (!running()) return;
      const now = performance.now();
      if (now - lastTrail < 32) return;
      lastTrail = now;
      if (trail.length >= MAX_TRAIL) trail.shift();
      const life = rand(0.65, 1.15);
      const p = spawn(false, true);
      Object.assign(p, {
        x: e.clientX + rand(-5, 5),
        y: e.clientY + rand(-5, 5),
        vx: rand(-16, 16),
        vy: rand(-28, -8),
        life,
        maxLife: life,
        base: 0.95,
        size: rand(6, 12),
      });
      trail.push(p);
    },
    { passive: true }
  );

  window.addEventListener("resize", () => {
    resize();
    sync();
  });
  document.addEventListener("visibilitychange", sync);
  reduce.addEventListener?.("change", sync);

  resize();
  sync();

  return {
    setEnabled(on) {
      if (on === enabled) return;
      enabled = on;
      bgCanvas.hidden = !on;
      if (trailCanvas) trailCanvas.hidden = !on;
      sync();
    },
  };
}