/**
 * Where should a wish live in the sky?
 *
 * Positions are deterministic for a given wish and viewport, gently avoid
 * readable text and the illustrated well, and never depend on the network.
 */

import { COLOR_KEYS, fallbackColor, hashString } from "./wishes.js";

const TAU = Math.PI * 2;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function lerp(from, to, amount) {
  return from + (to - from) * amount;
}

/** Small deterministic PRNG with a comfortable stream of bits. */
export function createRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function insideObstacle(x, y, obstacle, clearance) {
  if (!obstacle) return false;
  const pad = (obstacle.clearance ?? 0) + clearance;
  if (obstacle.shape === "ellipse") {
    const centerX = obstacle.x + obstacle.width / 2;
    const centerY = obstacle.y + (obstacle.centerY ?? 0.5) * obstacle.height;
    const radiusX = obstacle.width / 2 + pad;
    const radiusY = obstacle.height / 2 + pad;
    const dx = (x - centerX) / Math.max(1, radiusX);
    const dy = (y - centerY) / Math.max(1, radiusY);
    return dx * dx + dy * dy < 1;
  }
  return (
    x >= obstacle.x - pad &&
    x <= obstacle.x + obstacle.width + pad &&
    y >= obstacle.y - pad &&
    y <= obstacle.y + obstacle.height + pad
  );
}

function isClear(x, y, obstacles, clearance) {
  for (const obstacle of obstacles) {
    if (insideObstacle(x, y, obstacle, clearance)) return false;
  }
  return true;
}

function appearanceFor(wish, index, count, viewport) {
  const seed = hashString(`${wish.id}:appearance:v1`);
  const rng = createRng(seed);
  const density = count > 22 ? Math.max(0.72, Math.sqrt(22 / count)) : 1;
  const viewportScale = clamp(Math.min(viewport.width, viewport.height) / 900, 0.7, 1.08);
  const brightness = 0.7 + rng() * 0.5;

  return {
    color: COLOR_KEYS.includes(wish.color) ? wish.color : fallbackColor(wish.id),
    core: (2.05 + brightness * 1.45) * viewportScale * density,
    brightness,
    phase: rng() * TAU,
    twinkleSpeed: 0.38 + rng() * 0.72,
    depth: 0.62 + rng() * 0.55,
    tilt: (rng() - 0.5) * 0.5,
    order: index,
  };
}

/**
 * @param {Array<object>} wishes
 * @param {{width:number,height:number}} viewport
 * @param {Array<object>} obstacles - rects ({x,y,width,height}) or ellipses
 *   ({shape:"ellipse",x,y,width,height,centerY?}) in viewport coordinates.
 * @returns {Array<object>} the wishes, with screen positions and star styling.
 */
export function computeStarLayout(wishes, viewport, obstacles = []) {
  const width = Number(viewport?.width) || 0;
  const height = Number(viewport?.height) || 0;
  if (!Array.isArray(wishes) || !wishes.length || width <= 0 || height <= 0) return [];

  const marginX = clamp(width * 0.025, 16, 38);
  const area = {
    left: marginX,
    right: width - marginX,
    top: clamp(height * 0.075, 68, 120),
    bottom: height - clamp(height * 0.06, 28, 56),
  };
  if (area.right <= area.left || area.bottom <= area.top) return [];

  const count = wishes.length;
  const smallestSide = Math.min(width, height);
  const spacingBase = clamp(smallestSide * (count > 16 ? 0.088 : 0.116), 30, 92);
  const spacingScale = count > 12 ? Math.max(0.55, Math.sqrt(12 / count)) : 1;
  const desiredSpacing = Math.max(26, spacingBase * spacingScale);
  const clearance = clamp(smallestSide * 0.014, 6, 16);
  const placed = [];

  for (let index = 0; index < wishes.length; index += 1) {
    const wish = wishes[index];
    const rng = createRng(hashString(`${wish.id}:layout:v2`));
    let point = null;

    // A random dart thrown until it lands somewhere quiet.
    for (let attempt = 0; attempt < 170; attempt += 1) {
      const x = lerp(area.left, area.right, rng());
      const y = lerp(area.top, area.bottom, rng());
      if (!isClear(x, y, obstacles, clearance + 7)) continue;

      const required = attempt < 105 ? desiredSpacing : attempt < 145 ? desiredSpacing * 0.72 : 20;
      const tooClose = placed.some((other) => Math.hypot(other.x - x, other.y - y) < required);
      if (!tooClose) {
        point = { x, y };
        break;
      }
    }

    // Dense nights: sample a fine grid so every wish still finds a place.
    if (!point) {
      const step = clamp(Math.sqrt(((area.right - area.left) * (area.bottom - area.top)) / Math.max(1, count)) * 0.34, 18, 34);
      const columns = Math.max(1, Math.floor((area.right - area.left) / step));
      const rows = Math.max(1, Math.floor((area.bottom - area.top) / step));
      let best = null;
      let bestDistance = -1;

      for (let sample = 0; sample < 800; sample += 1) {
        const x = area.left + ((rng() * columns) | 0) * step + step * 0.5;
        const y = area.top + ((rng() * rows) | 0) * step + step * 0.5;
        if (x > area.right || y > area.bottom || !isClear(x, y, obstacles, clearance + 4)) continue;
        const nearest = placed.reduce((min, other) => Math.min(min, Math.hypot(other.x - x, other.y - y)), Infinity);
        if (nearest > bestDistance) {
          bestDistance = nearest;
          best = { x, y };
        }
        if (nearest >= desiredSpacing * 0.5) break;
      }
      point = best;
    }

    // An extremely crowded or obstructed viewport: place it anyway rather than
    // quietly losing someone's wish. The list view remains fully readable.
    if (!point) {
      point = { x: width * 0.5, y: area.top + (area.bottom - area.top) * 0.5 };
    }

    placed.push({
      ...wish,
      ...appearanceFor(wish, index, count, { width, height }),
      x: point.x,
      y: point.y,
    });
  }

  return placed;
}
