/**
 * The living sky: a small hand-painted canvas universe.
 *
 * No libraries, no network calls. Dust is pre-rendered once per resize and
 * wishes are drawn as additive-light sprites that gently breathe. New stars
 * rise out of the well and glide to their place in the night.
 */

import { STAR_COLORS } from "./lib/wishes.js";
import { computeStarLayout, createRng } from "./lib/sky-layout.js";

const TAU = Math.PI * 2;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function lerp(from, to, amount) {
  return from + (to - from) * amount;
}

function easeInOutCubic(value) {
  return value < 0.5 ? 4 * value * value * value : 1 - Math.pow(-2 * value + 2, 3) / 2;
}

function pickColor(rng) {
  const roll = rng();
  if (roll < 0.57) return "235, 240, 255";
  if (roll < 0.79) return "183, 211, 255";
  if (roll < 0.93) return "255, 227, 176";
  return "207, 190, 255";
}

function makeStarSprite(rgb) {
  const size = 256;
  const sprite = document.createElement("canvas");
  sprite.width = sprite.height = size;
  const context = sprite.getContext("2d");
  const center = size / 2;
  const [red, green, blue] = rgb;

  // A soft circular halo.
  const halo = context.createRadialGradient(center, center, 0, center, center, center);
  halo.addColorStop(0, "rgba(255,255,255,.95)");
  halo.addColorStop(0.055, "rgba(255,255,255,.78)");
  halo.addColorStop(0.12, `rgba(${red},${green},${blue},.74)`);
  halo.addColorStop(0.25, `rgba(${red},${green},${blue},.33)`);
  halo.addColorStop(0.5, `rgba(${red},${green},${blue},.13)`);
  halo.addColorStop(1, `rgba(${red},${green},${blue},0)`);
  context.fillStyle = halo;
  context.fillRect(0, 0, size, size);

  // Four tapered rays, with an overexposed heart.
  context.globalCompositeOperation = "lighter";
  const rays = context.createRadialGradient(center, center, 0, center, center, size * 0.495);
  rays.addColorStop(0, "rgba(255,255,255,.92)");
  rays.addColorStop(0.11, `rgba(${red},${green},${blue},.9)`);
  rays.addColorStop(0.32, `rgba(${red},${green},${blue},.36)`);
  rays.addColorStop(0.68, `rgba(${red},${green},${blue},.09)`);
  rays.addColorStop(1, `rgba(${red},${green},${blue},0)`);
  context.fillStyle = rays;
  context.beginPath();
  for (let point = 0; point < 8; point += 1) {
    const angle = -Math.PI / 2 + (point * Math.PI) / 4;
    const radius = point % 2 === 0 ? size * 0.492 : size * 0.045;
    const x = center + Math.cos(angle) * radius;
    const y = center + Math.sin(angle) * radius;
    if (point === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  }
  context.closePath();
  context.fill();

  context.fillStyle = "rgba(255,255,255,.96)";
  context.beginPath();
  context.arc(center, center, size * 0.042, 0, TAU);
  context.fill();

  return sprite;
}

export class StarSky {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {{
   *   getObstacles?: () => Array<object>,
   *   getOrigin?: () => ({x:number,y:number}|null),
   *   onSelect?: (id:string) => void
   * }} options
   */
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.context = canvas.getContext("2d", { alpha: true });
    this.options = options;
    this.width = 0;
    this.height = 0;
    this.dpr = 1;
    this.wishes = [];
    this.stars = [];
    this.meteorWishes = [];
    this.meteors = [];
    this.pendingMeteorIds = [];
    this.nextMeteorAt = 0;
    this.meteorRng = createRng(0x3a77c0de);
    this.season = "";
    this.fireworks = [];
    this.nextFireworkAt = 0;
    this.fireworkRng = createRng(0x6e657779);
    this.snowflakes = [];
    this.snowRng = createRng(0x5a0f1a4e);
    this.sprites = new Map();
    this.background = document.createElement("canvas");
    this.twinkles = [];
    this.hoveredId = null;
    this.raf = 0;
    this.running = false;
    this.parallax = { x: 0, y: 0, targetX: 0, targetY: 0 };
    this.reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    this.resizeQueued = false;

    this.handleResize = this.handleResize.bind(this);
    this.tick = this.tick.bind(this);
    this.onPointerMove = this.onPointerMove.bind(this);
    this.onPointerLeave = this.onPointerLeave.bind(this);
    this.onClick = this.onClick.bind(this);
    this.onReducedMotionChange = this.onReducedMotionChange.bind(this);
    this.onWindowPointerMove = this.onWindowPointerMove.bind(this);
  }

  mount() {
    this.measure();
    window.addEventListener("resize", this.handleResize, { passive: true });
    window.visualViewport?.addEventListener("resize", this.handleResize, { passive: true });
    window.addEventListener("pointermove", this.onWindowPointerMove, { passive: true });
    document.addEventListener("pointerleave", this.onPointerLeave, { passive: true });
    this.canvas.addEventListener("pointermove", this.onPointerMove, { passive: true });
    this.canvas.addEventListener("pointerleave", this.onPointerLeave, { passive: true });
    this.canvas.addEventListener("click", this.onClick);
    this.reducedMotion.addEventListener?.("change", this.onReducedMotionChange);

    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver(() => this.queueResize());
      this.resizeObserver.observe(this.canvas);
    }
    this.start();
  }

  queueResize() {
    if (this.resizeQueued) return;
    this.resizeQueued = true;
    requestAnimationFrame(() => {
      this.resizeQueued = false;
      this.handleResize();
    });
  }

  handleResize() {
    const previousWidth = this.width;
    const previousHeight = this.height;
    this.measure();
    if (previousWidth === this.width && previousHeight === this.height) return;
    this.relayout(false);
    this.meteors = [];
    if (this.meteorWishes.length) this.nextMeteorAt = performance.now() + 1200;
    this.fireworks = [];
    if (this.season === "newyear") this.nextFireworkAt = performance.now() + 700;
    if (this.season === "christmas") this.makeSnowflakes();
  }

  measure() {
    const rect = this.canvas.getBoundingClientRect();
    const width = Math.max(0, Math.round(rect.width));
    const height = Math.max(0, Math.round(rect.height));
    const dpr = clamp(window.devicePixelRatio || 1, 1, 2);
    const changed = width !== this.width || height !== this.height || dpr !== this.dpr;
    this.width = width;
    this.height = height;
    this.dpr = dpr;
    if (!changed || !width || !height) return false;
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
    this.paintBackground();
    return true;
  }

  paintBackground() {
    const { width, height, dpr } = this;
    const bg = this.background;
    bg.width = Math.round(width * dpr);
    bg.height = Math.round(height * dpr);
    const context = bg.getContext("2d");
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.clearRect(0, 0, width, height);

    const rng = createRng(0x51a7f11e);
    const scale = clamp((width * height) / (1440 * 900), 0.34, 2.4);

    // A diagonal river of very quiet nebula light.
    const start = { x: width * 0.92, y: -height * 0.08 };
    const end = { x: width * 0.36, y: height * 1.08 };
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const length = Math.hypot(dx, dy) || 1;
    const perpX = -dy / length;
    const perpY = dx / length;
    const bandColor = (t) =>
      t < 0.45 ? [88, 110, 220] : t < 0.74 ? [99, 142, 210] : [150, 164, 228];

    context.save();
    context.globalCompositeOperation = "screen";
    for (let index = 0; index < 7; index += 1) {
      const t = 0.07 + index * 0.145;
      const cx = lerp(start.x, end.x, t) + perpX * (rng() - 0.5) * width * 0.08;
      const cy = lerp(start.y, end.y, t) + perpY * (rng() - 0.5) * height * 0.08;
      const radius = Math.max(width, height) * (0.17 + rng() * 0.09);
      const [r, g, b] = bandColor(t);
      const glow = context.createRadialGradient(cx, cy, 0, cx, cy, radius);
      glow.addColorStop(0, `rgba(${r}, ${g}, ${b}, .085)`);
      glow.addColorStop(0.36, `rgba(${r}, ${g}, ${b}, .035)`);
      glow.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
      context.fillStyle = glow;
      context.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
    }
    context.restore();

    // Uniform field of very small stars.
    const dustCount = Math.round(300 * scale);
    for (let index = 0; index < dustCount; index += 1) {
      const x = rng() * width;
      const y = rng() * height;
      const radius = 0.32 + Math.pow(rng(), 3.2) * 1.15;
      const alpha = 0.11 + Math.pow(rng(), 2.4) * 0.46;
      context.fillStyle = `rgba(${pickColor(rng)}, ${alpha.toFixed(3)})`;
      context.beginPath();
      context.arc(x, y, radius, 0, TAU);
      context.fill();
    }

    // Denser star-dust huddled along the river.
    const riverCount = Math.round(600 * scale);
    const gaussian = () => (rng() + rng() + rng() + rng() - 2) * 0.72;
    for (let index = 0; index < riverCount; index += 1) {
      const t = Math.pow(rng(), 0.92);
      const cx = lerp(start.x, end.x, t);
      const cy = lerp(start.y, end.y, t);
      const spread = Math.max(width * 0.122, 44) * (0.66 + 0.5 * Math.sin(t * Math.PI));
      const offset = gaussian() * spread;
      const x = cx + perpX * offset;
      const y = cy + perpY * offset;
      if (x < -4 || x > width + 4 || y < -4 || y > height + 4) continue;
      const radius = 0.28 + Math.pow(rng(), 2.1) * 1.07;
      const alpha = 0.1 + Math.pow(rng(), 2) * 0.5;
      context.fillStyle = `rgba(${pickColor(rng)}, ${alpha.toFixed(3)})`;
      context.beginPath();
      context.arc(x, y, radius, 0, TAU);
      context.fill();
    }

    // A sprinkle of slightly plumper, softly glowing pinpricks in the river.
    const plumpCount = Math.round(27 * scale);
    for (let index = 0; index < plumpCount; index += 1) {
      const t = rng();
      const cx = lerp(start.x, end.x, t);
      const cy = lerp(start.y, end.y, t);
      const spread = Math.max(width * 0.1, 34);
      const x = cx + perpX * gaussian() * spread;
      const y = cy + perpY * gaussian() * spread;
      if (x < 0 || x > width || y < 0 || y > height) continue;
      const radius = 1.4 + rng() * 2.1;
      const color = pickColor(rng);
      const glow = context.createRadialGradient(x, y, 0, x, y, radius * 3.4);
      glow.addColorStop(0, `rgba(${color}, .5)`);
      glow.addColorStop(0.28, `rgba(${color}, .17)`);
      glow.addColorStop(1, `rgba(${color}, 0)`);
      context.fillStyle = glow;
      context.fillRect(x - radius * 3.4, y - radius * 3.4, radius * 6.8, radius * 6.8);
      context.fillStyle = `rgba(${color}, .72)`;
      context.beginPath();
      context.arc(x, y, Math.max(0.6, radius * 0.34), 0, TAU);
      context.fill();
    }

    // A handful of stars near the well catch the light.
    const warm = [
      [0.68, 0.19, 1.6],
      [0.82, 0.13, 1.15],
      [0.63, 0.36, 1.2],
      [0.9, 0.33, 1.5],
      [0.55, 0.2, 1.05],
      [0.86, 0.43, 1.25],
    ];
    for (const [fx, fy, radius] of warm) {
      const x = width * fx + (rng() - 0.5) * 30;
      const y = height * fy + (rng() - 0.5) * 30;
      const color = rng() < 0.4 ? "255, 225, 172" : "180, 211, 255";
      const glow = context.createRadialGradient(x, y, 0, x, y, radius * 6);
      glow.addColorStop(0, `rgba(${color}, .55)`);
      glow.addColorStop(0.3, `rgba(${color}, .16)`);
      glow.addColorStop(1, `rgba(${color}, 0)`);
      context.fillStyle = glow;
      context.fillRect(x - radius * 6, y - radius * 6, radius * 12, radius * 12);
      context.fillStyle = "rgba(247, 249, 255, .78)";
      context.beginPath();
      context.arc(x, y, radius * 0.5, 0, TAU);
      context.fill();
    }

    // These few stay awake and shimmer over the static dust.
    this.twinkles = [];
    const twinkleCount = Math.round(28 * scale);
    for (let index = 0; index < twinkleCount; index += 1) {
      const x = rng() * width;
      const y = rng() * height;
      // Prefer the sky where wishes live, but leave one or two in the margins.
      this.twinkles.push({
        x,
        y,
        r: 0.55 + rng() * 0.85,
        base: 0.16 + rng() * 0.22,
        amp: 0.18 + rng() * 0.28,
        speed: 0.55 + rng() * 1.25,
        phase: rng() * TAU,
        color: pickColor(rng),
      });
    }
  }

  spriteFor(color) {
    if (!this.sprites.has(color)) {
      const rgb = (STAR_COLORS[color] ?? STAR_COLORS.gold).rgb;
      this.sprites.set(color, makeStarSprite(rgb));
    }
    return this.sprites.get(color);
  }

  makeLayout() {
    if (!this.width || !this.height) return [];
    const obstacles = this.options.getObstacles?.() ?? [];
    return computeStarLayout(this.wishes, { width: this.width, height: this.height }, obstacles);
  }

  /**
   * Show a new cast of wishes. Existing stars keep their birth time; brand-new
   * ones lift off from the mouth of the well, one twinkling arc at a time.
   */
  setWishes(wishes, { initial = false } = {}) {
    this.wishes = (wishes ?? []).map((wish) => ({
      id: wish.id,
      color: wish.color,
    }));
    const previous = new Map(this.stars.map((star) => [star.id, star]));
    const now = performance.now();
    const animate = !this.reducedMotion.matches;
    const count = Math.max(1, this.wishes.length);

    this.stars = this.makeLayout().map((star, index) => {
      const old = previous.get(star.id);
      if (old) {
        return { ...star, bornAt: old.bornAt, flightDuration: old.flightDuration };
      }
      let bornAt = 0;
      let flightDuration = 0;
      if (animate) {
        if (initial) {
          bornAt = now + 430 + (index / count) * 1360;
          flightDuration = 1.15;
        } else {
          bornAt = now + 220;
          flightDuration = 1.55;
        }
      }
      return { ...star, bornAt, flightDuration };
    });
    this.draw(performance.now());
    this.queueFrame();
  }

  /** Put on (or take off) one of the two limited holiday scenes. */
  setSeason(season) {
    const next = season === "newyear" || season === "christmas" ? season : "";
    if (this.season === next) return;
    this.season = next;
    this.fireworks = [];
    this.nextFireworkAt = next === "newyear" ? performance.now() + 650 + this.fireworkRng() * 500 : 0;
    if (next === "christmas") this.makeSnowflakes();
    else this.snowflakes = [];
    this.queueFrame();
  }

  makeSnowflakes() {
    this.snowflakes = [];
    if (this.season !== "christmas" || !this.width || !this.height) return;
    const count = Math.round(clamp((this.width * this.height) / 13000, 22, 72));
    const crystalCount = Math.max(4, Math.round(count * 0.16));
    for (let index = 0; index < count; index += 1) {
      const crystal = index < crystalCount;
      this.snowflakes.push({
        x: this.snowRng(),
        y: this.snowRng(),
        speed: 0.027 + this.snowRng() * 0.038,
        radius: crystal ? 2.6 + this.snowRng() * 1.6 : 0.9 + this.snowRng() * 1.85,
        drift: 4 + this.snowRng() * 10,
        sway: 0.5 + this.snowRng() * 0.9,
        phase: this.snowRng() * TAU,
        alpha: 0.34 + this.snowRng() * 0.4,
        crystal,
        spin: (this.snowRng() - 0.5) * 0.45,
      });
    }
  }

  drawSnow(time) {
    if (this.season !== "christmas" || !this.snowflakes.length) return;
    const context = this.context;
    const seconds = this.reducedMotion.matches ? 0 : time;
    context.save();
    context.globalCompositeOperation = "source-over";
    context.fillStyle = "#eef5ff";
    context.strokeStyle = "#edf5ff";
    context.lineWidth = 0.85;
    context.lineCap = "round";
    for (const flake of this.snowflakes) {
      const fall = ((flake.y + seconds * flake.speed) % 1 + 1) % 1;
      const x = flake.x * this.width + Math.sin(seconds * flake.sway + flake.phase) * flake.drift;
      const y = -16 + fall * (this.height + 32);
      const shimmer = this.reducedMotion.matches ? 1 : 0.9 + 0.1 * Math.sin(seconds * 2.2 + flake.phase);
      context.globalAlpha = clamp(flake.alpha * shimmer, 0, 0.9);
      if (flake.crystal) {
        const rotation = seconds * flake.spin + flake.phase * 0.2;
        context.beginPath();
        for (let arm = 0; arm < 3; arm += 1) {
          const angle = rotation + (arm * Math.PI) / 3;
          const dx = Math.cos(angle) * flake.radius;
          const dy = Math.sin(angle) * flake.radius;
          context.moveTo(x - dx, y - dy);
          context.lineTo(x + dx, y + dy);
        }
        context.stroke();
        context.beginPath();
        context.arc(x, y, 0.8, 0, TAU);
        context.fill();
      } else {
        context.beginPath();
        context.arc(x, y, flake.radius, 0, TAU);
        context.fill();
      }
    }
    context.restore();
  }

  updateFireworks(now) {
    if (this.season !== "newyear") return;
    this.fireworks = this.fireworks.filter((burst) => now - burst.startedAt < burst.duration);
    if (now < this.nextFireworkAt) return;
    if (this.fireworks.length >= 1) {
      this.nextFireworkAt = now + 500;
      return;
    }
    this.launchFirework(now);
  }

  launchFirework(now) {
    if (!this.width || !this.height || this.reducedMotion.matches) return;
    const { width, height } = this;
    const small = width < 620;
    const palette = ["gold", "rose", "ember", "tide", "dusk"];
    const primary = palette[Math.floor(this.fireworkRng() * palette.length)];
    const secondary = palette[Math.floor(this.fireworkRng() * palette.length)];
    const count = 28 + Math.floor(this.fireworkRng() * 12);
    const spread = Math.min(width, height) * (small ? 0.125 + this.fireworkRng() * 0.055 : 0.095 + this.fireworkRng() * 0.06);
    const particles = Array.from({ length: count }, (_, index) => ({
      angle: (index / count) * TAU + (this.fireworkRng() - 0.5) * 0.26,
      speed: spread * (0.56 + this.fireworkRng() * 0.54),
      size: 1.2 + this.fireworkRng() * 1.6,
      phase: this.fireworkRng() * TAU,
      color: this.fireworkRng() < 0.72 ? primary : secondary,
    }));
    const duration = 1500 + this.fireworkRng() * 650;
    this.fireworks.push({
      x: lerp(width * (small ? 0.24 : 0.5), width * (small ? 0.88 : 0.94), this.fireworkRng()),
      y: lerp(height * (small ? 0.42 : 0.14), height * (small ? 0.58 : 0.53), this.fireworkRng()),
      startedAt: now,
      duration,
      particles,
    });
    this.nextFireworkAt = now + duration + lerp(1500, 3600, this.fireworkRng());
  }

  drawFireworks(now) {
    if (!this.fireworks.length) return;
    const context = this.context;
    for (const burst of this.fireworks) {
      const progress = (now - burst.startedAt) / burst.duration;
      if (progress < 0 || progress > 1) continue;
      const fade = Math.pow(1 - progress, 1.25);
      const bloom = 1 - Math.pow(1 - progress, 3);
      context.save();
      context.globalCompositeOperation = "lighter";
      context.lineCap = "round";
      for (const particle of burst.particles) {
        const distance = particle.speed * bloom;
        const x = burst.x + Math.cos(particle.angle) * distance;
        const y = burst.y + Math.sin(particle.angle) * distance + 30 * progress * progress;
        const previous = Math.max(0, progress - 0.07);
        const previousBloom = 1 - Math.pow(1 - previous, 3);
        const tail = particle.speed * previousBloom;
        const tailX = burst.x + Math.cos(particle.angle) * tail;
        const tailY = burst.y + Math.sin(particle.angle) * tail + 30 * previous * previous;
        const rgb = (STAR_COLORS[particle.color] ?? STAR_COLORS.gold).rgb.join(",");
        const twinkle = 0.72 + 0.28 * Math.sin(progress * 30 + particle.phase);
        const alpha = Math.max(0, fade * twinkle);
        context.globalAlpha = alpha;
        context.strokeStyle = `rgb(${rgb})`;
        context.lineWidth = Math.max(0.55, particle.size * 1.0 * fade);
        context.beginPath();
        context.moveTo(tailX, tailY);
        context.lineTo(x, y);
        context.stroke();
        context.fillStyle = `rgb(${rgb})`;
        context.beginPath();
        context.arc(x, y, Math.max(0.45, particle.size * (0.45 + 0.55 * (1 - progress))), 0, TAU);
        context.fill();
        context.fillStyle = "rgba(255, 255, 255, .95)";
        context.globalAlpha = alpha * 0.9;
        context.beginPath();
        context.arc(x, y, Math.max(0.24, particle.size * 0.48), 0, TAU);
        context.fill();
      }
      if (progress < 0.28) {
        const flash = (1 - progress / 0.28) * 0.75;
        const sprite = this.spriteFor(burst.particles[0].color);
        const size = Math.min(this.width, this.height) * 0.16 * flash + 16;
        context.globalAlpha = flash;
        context.drawImage(sprite, burst.x - size / 2, burst.y - size / 2, size, size);
      }
      context.restore();
    }
  }

  /**
   * Wishes that no longer hold a fixed place in the sky still live in the
   * atlas. They cross the canvas now and then as meteors, no more than two at
   * a time, so the night stays readable (and cheap to draw).
   */
  setMeteors(wishes, { initial = false } = {}) {
    const previousIds = new Set(this.meteorWishes.map((wish) => wish.id));
    this.meteorWishes = (Array.isArray(wishes) ? wishes : [])
      .filter((wish) => wish && typeof wish.id === "string")
      .map((wish) => ({ id: wish.id, color: wish.color }));
    const available = new Set(this.meteorWishes.map((wish) => wish.id));
    const now = performance.now();
    this.pendingMeteorIds = this.pendingMeteorIds.filter((id) => available.has(id));
    this.meteors = this.meteors.filter((meteor) => available.has(meteor.id));
    if (!this.meteorWishes.length) {
      this.meteors = [];
      this.pendingMeteorIds = [];
      this.nextMeteorAt = 0;
      return;
    }
    if (initial) {
      this.meteors = [];
      this.pendingMeteorIds = [];
      this.nextMeteorAt = now + 1400 + this.meteorRng() * 900;
    } else {
      const fresh = this.meteorWishes.filter((wish) => !previousIds.has(wish.id));
      for (const wish of fresh) {
        if (!this.pendingMeteorIds.includes(wish.id)) this.pendingMeteorIds.push(wish.id);
      }
      if (fresh.length) this.nextMeteorAt = Math.min(this.nextMeteorAt || Infinity, now + 450);
      else if (!this.nextMeteorAt) this.nextMeteorAt = now + 1800;
    }
    this.queueFrame();
  }

  updateMeteors(now) {
    if (!this.meteorWishes.length) return;
    this.meteors = this.meteors.filter((meteor) => now - meteor.startedAt < meteor.duration);
    if (now < this.nextMeteorAt) return;
    if (this.meteors.length >= 2) {
      this.nextMeteorAt = now + 600;
      return;
    }
    let chosen = null;
    while (this.pendingMeteorIds.length) {
      const id = this.pendingMeteorIds.shift();
      chosen = this.meteorWishes.find((wish) => wish.id === id) ?? null;
      if (chosen) break;
    }
    if (!chosen) {
      chosen = this.meteorWishes[Math.floor(this.meteorRng() * this.meteorWishes.length)];
    }
    this.launchMeteor(now, chosen);
  }

  launchMeteor(now, wish) {
    if (!wish || !this.width || !this.height || this.reducedMotion.matches) return;
    const { width, height } = this;
    const startX = lerp(width * 0.42, width * 1.06, this.meteorRng());
    const startY = lerp(-height * 0.04, height * 0.34, this.meteorRng());
    const length = lerp(width * 0.27, width * 0.46, this.meteorRng());
    const angle = lerp(Math.PI * 0.78, Math.PI * 0.92, this.meteorRng());
    const duration = lerp(1150, 1850, this.meteorRng());
    this.meteors.push({
      id: wish.id,
      color: wish.color,
      startX,
      startY,
      endX: startX + Math.cos(angle) * length,
      endY: startY + Math.sin(angle) * length,
      startedAt: now,
      duration,
      size: lerp(0.82, 1.22, this.meteorRng()),
    });
    this.nextMeteorAt = now + duration + lerp(1900, 5200, this.meteorRng());
  }

  drawMeteors(now) {
    if (!this.meteors.length) return;
    const context = this.context;
    const tailLength = clamp(this.width * 0.2, 130, 300);
    for (const meteor of this.meteors) {
      const progress = (now - meteor.startedAt) / meteor.duration;
      if (progress < 0 || progress > 1) continue;
      const eased = 1 - Math.pow(1 - progress, 2.2);
      const x = lerp(meteor.startX, meteor.endX, eased);
      const y = lerp(meteor.startY, meteor.endY, eased);
      const angle = Math.atan2(meteor.endY - meteor.startY, meteor.endX - meteor.startX);
      const tail = tailLength * meteor.size;
      const tailX = x - Math.cos(angle) * tail;
      const tailY = y - Math.sin(angle) * tail;
      const fade = Math.min(1, progress * 12) * (1 - Math.pow(progress, 2.4));
      if (fade <= 0) continue;
      const rgb = (STAR_COLORS[meteor.color] ?? STAR_COLORS.gold).rgb.join(",");
      const trail = context.createLinearGradient(x, y, tailX, tailY);
      trail.addColorStop(0, `rgba(255, 255, 255, ${(0.92 * fade).toFixed(3)})`);
      trail.addColorStop(0.12, `rgba(${rgb}, ${(0.76 * fade).toFixed(3)})`);
      trail.addColorStop(0.46, `rgba(${rgb}, ${(0.24 * fade).toFixed(3)})`);
      trail.addColorStop(1, `rgba(${rgb}, 0)`);
      context.save();
      context.globalCompositeOperation = "lighter";
      context.lineCap = "round";
      for (const [lineWidth, alpha] of [[7.5, 0.22], [2.6, 0.82], [0.9, 0.96]]) {
        context.globalAlpha = alpha * fade;
        context.strokeStyle = trail;
        context.lineWidth = lineWidth * meteor.size;
        context.beginPath();
        context.moveTo(x, y);
        context.lineTo(tailX, tailY);
        context.stroke();
      }
      const sprite = this.spriteFor(meteor.color);
      const headSize = 42 * meteor.size;
      context.globalAlpha = Math.min(1, 0.92 * fade);
      context.drawImage(sprite, x - headSize / 2, y - headSize / 2, headSize, headSize);
      context.restore();
    }
  }

  /** Recompute positions after a resize or a font/layout change. */
  relayout(redraw = true) {
    if (!this.width || !this.height) return;
    const previous = new Map(this.stars.map((star) => [star.id, star]));
    this.stars = this.makeLayout().map((star) => {
      const old = previous.get(star.id);
      return {
        ...star,
        bornAt: old?.bornAt ?? 0,
        flightDuration: old?.flightDuration ?? 0,
      };
    });
    if (redraw) this.draw(performance.now());
    this.queueFrame();
  }

  start() {
    if (this.running) return;
    this.running = true;
    if (this.reducedMotion.matches) {
      this.draw(performance.now());
      return;
    }
    this.raf = requestAnimationFrame(this.tick);
  }

  queueFrame() {
    if (this.running && !this.reducedMotion.matches && !this.raf) {
      this.raf = requestAnimationFrame(this.tick);
    }
  }

  tick(now) {
    this.raf = 0;
    if (!this.running) return;
    this.parallax.x += (this.parallax.targetX - this.parallax.x) * 0.045;
    this.parallax.y += (this.parallax.targetY - this.parallax.y) * 0.045;
    this.draw(now);
    if (!this.reducedMotion.matches) this.raf = requestAnimationFrame(this.tick);
  }

  onReducedMotionChange() {
    const reduce = this.reducedMotion.matches;
    if (reduce) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
      for (const star of this.stars) {
        star.bornAt = 0;
        star.flightDuration = 0;
      }
      this.meteors = [];
      this.pendingMeteorIds = [];
      this.fireworks = [];
      this.parallax.x = this.parallax.y = 0;
      this.draw(performance.now());
    } else if (!this.raf) {
      if (this.meteorWishes.length) this.nextMeteorAt = performance.now() + 900;
      if (this.season === "newyear") this.nextFireworkAt = performance.now() + 700;
      this.raf = requestAnimationFrame(this.tick);
    }
  }

  getStarPosition(star) {
    return {
      x: star.x + this.parallax.x * star.depth,
      y: star.y + this.parallax.y * star.depth,
    };
  }

  /** Which star is under a viewport coordinate? (Ignores stars still in flight.) */
  starAt(clientX, clientY) {
    const now = performance.now();
    let nearest = null;
    let nearestDistance = Infinity;
    for (const star of this.stars) {
      if (now - star.bornAt < star.flightDuration * 1000) continue;
      const position = this.getStarPosition(star);
      const distance = Math.hypot(clientX - position.x, clientY - position.y);
      const reach = Math.max(29, star.core * 4.9 + 13);
      if (distance <= reach && distance < nearestDistance) {
        nearest = star;
        nearestDistance = distance;
      }
    }
    return nearest;
  }

  onPointerMove(event) {
    if (event.pointerType === "touch") return;
    const star = this.starAt(event.clientX, event.clientY);
    const nextId = star?.id ?? null;
    if (nextId === this.hoveredId) return;
    this.hoveredId = nextId;
    this.canvas.style.cursor = nextId ? "pointer" : "default";
    if (this.reducedMotion.matches) this.draw(performance.now());
  }

  onPointerLeave() {
    if (this.hoveredId !== null) {
      this.hoveredId = null;
      this.canvas.style.cursor = "default";
      if (this.reducedMotion.matches) this.draw(performance.now());
    }
    this.parallax.targetX = 0;
    this.parallax.targetY = 0;
  }

  onWindowPointerMove(event) {
    if (event.pointerType === "touch") return;
    this.parallax.targetX = (0.5 - event.clientX / this.width) * 15;
    this.parallax.targetY = (0.5 - event.clientY / this.height) * 11;
  }

  onClick(event) {
    if (event.button && event.button !== 0) return;
    const star = this.starAt(event.clientX, event.clientY);
    if (star) {
      event.preventDefault();
      this.options.onSelect?.(star.id);
    }
  }

  draw(now) {
    if (!this.width || !this.height) return;
    const context = this.context;
    const { width, height, dpr } = this;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.globalAlpha = 1;
    context.globalCompositeOperation = "source-over";
    context.clearRect(0, 0, this.canvas.width, this.canvas.height);
    context.drawImage(this.background, 0, 0);
    context.setTransform(dpr, 0, 0, dpr, 0, 0);

    const time = now / 1000;
    if (!this.reducedMotion.matches) {
      this.updateMeteors(now);
      this.updateFireworks(now);
    }

    // Gently wake the static dust.
    for (const twinkle of this.twinkles) {
      const alpha = twinkle.base + twinkle.amp * Math.sin(time * twinkle.speed + twinkle.phase);
      if (alpha <= 0.01) continue;
      context.fillStyle = `rgba(${twinkle.color}, ${clamp(alpha, 0, 1).toFixed(3)})`;
      context.beginPath();
      context.arc(twinkle.x, twinkle.y, twinkle.r, 0, TAU);
      context.fill();
    }

    // The mouth of the well is where every rising star begins.
    const origin = this.options.getOrigin?.() ?? {
      x: width * 0.76,
      y: height * 0.61,
    };

    context.globalCompositeOperation = "lighter";
    for (const star of this.stars) {
      const age = (now - star.bornAt) / 1000;
      if (age < 0) continue;
      const flying = star.flightDuration > 0 && age < star.flightDuration;
      const final = this.getStarPosition(star);
      let x = final.x;
      let y = final.y;
      let alpha = 1;
      let scale = 1;
      let rotation = 0;

      if (flying) {
        const raw = clamp(age / star.flightDuration, 0, 1);
        const eased = easeInOutCubic(raw);
        const lift = Math.max(48, Math.abs(origin.y - final.y) * 0.36);
        const side = Math.sin(star.phase) * Math.min(54, width * 0.04);
        const control = {
          x: origin.x + (final.x - origin.x) * 0.28 + side,
          y: Math.min(origin.y, final.y) - lift,
        };
        const positionAt = (progress) => {
          const inverse = 1 - progress;
          return {
            x: inverse * inverse * origin.x + 2 * inverse * progress * control.x + progress * progress * final.x,
            y: inverse * inverse * origin.y + 2 * inverse * progress * control.y + progress * progress * final.y,
          };
        };
        const here = positionAt(eased);
        x = here.x;
        y = here.y;

        // A short trail of fading light along the same curve.
        const sprite = this.spriteFor(star.color);
        for (let tail = 3; tail >= 1; tail -= 1) {
          const earlier = raw - tail * 0.032;
          if (earlier <= 0) continue;
          const ghost = positionAt(easeInOutCubic(earlier));
          const ghostSize = star.core * 13 * (0.5 + eased * 0.5);
          context.globalAlpha = Math.min(0.22, alpha * 0.16 * (4 - tail));
          context.drawImage(sprite, ghost.x - ghostSize / 2, ghost.y - ghostSize / 2, ghostSize, ghostSize);
        }
        alpha = Math.min(1, raw * 3.4) * (0.62 + 0.38 * eased);
        scale = 0.2 + eased * 0.8 + Math.sin(raw * Math.PI) * 0.2;
        rotation = (1 - eased) * 1.8 + star.tilt;
      } else {
        const breath = Math.sin(time * star.twinkleSpeed + star.phase);
        alpha = 0.82 + 0.18 * breath;
        scale = 0.94 + 0.06 * breath + 0.018 * Math.sin(time * 0.63 + star.phase);
        rotation = star.tilt + 0.06 * Math.sin(time * 0.33 + star.phase);
      }

      const sprite = this.spriteFor(star.color);
      const display = star.core * 18 * scale;
      context.globalAlpha = clamp(alpha * star.brightness, 0, 1);
      context.save();
      context.translate(x, y);
      context.rotate(rotation);
      context.drawImage(sprite, -display / 2, -display / 2, display, display);
      context.restore();

      // Crisp snowy heart on top of the soft glow.
      context.globalAlpha = clamp(alpha, 0, 1);
      context.fillStyle = "#ffffff";
      context.beginPath();
      context.arc(x, y, Math.max(0.78, star.core * 0.5 * scale), 0, TAU);
      context.fill();

      if (!flying) {
        // A second, slower aura makes each wish read as a living star.
        const rgb = (STAR_COLORS[star.color] ?? STAR_COLORS.gold).rgb.join(",");
        const pulse = 0.5 + 0.5 * Math.sin(time * 0.8 * star.twinkleSpeed + star.phase);
        const auraRadius = star.core * (10.5 + pulse * 2.2);
        const aura = context.createRadialGradient(x, y, star.core * 1.2, x, y, auraRadius);
        aura.addColorStop(0, `rgba(${rgb}, ${(0.12 + 0.07 * pulse).toFixed(3)})`);
        aura.addColorStop(0.55, `rgba(${rgb}, ${(0.035 + 0.025 * pulse).toFixed(3)})`);
        aura.addColorStop(1, `rgba(${rgb}, 0)`);
        context.globalAlpha = 1;
        context.fillStyle = aura;
        context.beginPath();
        context.arc(x, y, auraRadius, 0, TAU);
        context.fill();
      }

      if (!flying && this.hoveredId === star.id) {
        const rgb = (STAR_COLORS[star.color] ?? STAR_COLORS.gold).rgb.join(",");
        context.globalCompositeOperation = "source-over";
        context.globalAlpha = 0.6 + 0.2 * Math.sin(time * 2.6 + star.phase);
        context.strokeStyle = `rgba(${rgb}, .68)`;
        context.lineWidth = 1;
        context.beginPath();
        context.arc(x, y, Math.max(22, star.core * 5.4) + Math.sin(time * 2.6 + star.phase) * 1.8, 0, TAU);
        context.stroke();
        context.globalCompositeOperation = "lighter";
      }
    }
    if (!this.reducedMotion.matches) {
      this.drawMeteors(now);
      this.drawFireworks(now);
    }
    if (this.season === "christmas") this.drawSnow(time);
    context.globalAlpha = 1;
    context.globalCompositeOperation = "source-over";
  }
}
