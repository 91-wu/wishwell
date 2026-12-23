/**
 * Wishwell's small, shared vocabulary.
 *
 * These helpers run both in the browser and in the GitHub Action, so the
 * website and the keeper of the well always agree on what a wish is.
 */

export const WISH_TEXT_LIMIT = 60;
export const NOTE_TEXT_LIMIT = 120;
export const STORED_NOTE_LIMIT = 400;
export const LOCAL_WISH_LIMIT = 50;
export const SKY_STAR_LIMIT = 60;
export const LOCAL_STORAGE_KEY = "wishwell:local-wishes:v1";
export const DRAFT_STORAGE_KEY = "wishwell:composer-draft:v1";
export const SOUND_STORAGE_KEY = "wishwell:sound:v1";
export const COLOR_MARKER = /<!--\s*wishwell:color\s*=\s*([a-z]+)\s*-->/gi;

export const COLOR_KEYS = Object.freeze(["gold", "tide", "rose", "dusk", "ember"]);
export const ATLAS_FILTERS = Object.freeze(["all", "open", "closed"]);

/** Which limited scene should tonight wear? New Year's Day, local time. */
export function resolveSeason(now = new Date(), search = "") {
  let override = "";
  try {
    override = new URLSearchParams(String(search ?? "").replace(/^\?/, ""))
      .get("season")
      ?.trim()
      .toLowerCase() ?? "";
  } catch {
    override = "";
  }
  if (override === "newyear" || override === "christmas") return override;
  if (override === "off" || override === "classic") return "";
  const date = now instanceof Date ? now : new Date(now);
  if (Number.isNaN(date.getTime())) return "";
  if (date.getMonth() === 11 && (date.getDate() === 24 || date.getDate() === 25)) return "christmas";
  return date.getMonth() === 0 && date.getDate() === 1 ? "newyear" : "";
}

export const STAR_COLORS = Object.freeze({
  gold: Object.freeze({ label: "月金", hex: "#ffd692", rgb: [255, 214, 146] }),
  tide: Object.freeze({ label: "潮青", hex: "#7fe7dc", rgb: [127, 231, 220] }),
  rose: Object.freeze({ label: "霞粉", hex: "#ffa1b5", rgb: [255, 161, 181] }),
  dusk: Object.freeze({ label: "夜紫", hex: "#b8a1ff", rgb: [184, 161, 255] }),
  ember: Object.freeze({ label: "灯火", hex: "#ffb477", rgb: [255, 180, 119] }),
});

const TITLE_PREFIX = /^(?:【\s*(?:许愿|星愿)\s*】|\[\s*(?:许愿|星愿)\s*\]|(?:许愿|星愿|wish)\s*[:：])\s*/i;
const REPO_PATTERN = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

/** Count user-perceived characters rather than UTF-16 code units. */
export function textLength(value) {
  return Array.from(typeof value === "string" ? value : "").length;
}

/** Keep at most `limit` user-perceived characters. */
export function clipText(value, limit) {
  const chars = Array.from(typeof value === "string" ? value : "");
  if (chars.length <= limit) return chars.join("");
  return `${chars.slice(0, Math.max(0, limit - 1)).join("")}…`;
}

/**
 * Turn an issue title into a tidy, single-line wish.
 * The issue template starts with "许愿：" — that scaffolding is not the wish.
 */
export function cleanWishTitle(rawTitle) {
  let title = String(rawTitle ?? "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  let previous = "";
  while (title !== previous) {
    previous = title;
    title = title.replace(TITLE_PREFIX, "").trim();
  }
  return title;
}

/** Parse the optional colour a visitor chose on the website. */
export function readColorChoice(rawBody) {
  let chosen = "";
  const body = String(rawBody ?? "");
  COLOR_MARKER.lastIndex = 0;
  for (const match of body.matchAll(COLOR_MARKER)) {
    const candidate = match[1].toLowerCase();
    if (COLOR_KEYS.includes(candidate)) chosen = candidate;
  }
  return chosen;
}

/** Remove HTML comments and give the note a calm, predictable shape. */
export function cleanNote(rawBody, limit = STORED_NOTE_LIMIT) {
  const body = String(rawBody ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return clipText(body, limit);
}

/** A small, stable FNV-1a hash with a final avalanche step. */
export function hashString(value) {
  let hash = 2166136261 >>> 0;
  const text = String(value ?? "");
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x7feb352d) >>> 0;
  hash ^= hash >>> 15;
  hash = Math.imul(hash, 0x846ca68b) >>> 0;
  hash ^= hash >>> 16;
  return hash >>> 0;
}

/** The colour of a wish that did not pick one on the website. */
export function fallbackColor(seed) {
  return COLOR_KEYS[hashString(`colour:${seed}`) % COLOR_KEYS.length];
}

/** A wish counts as a star as long as it has a title that isn't just a prefix. */
export function isWishIssue(issue) {
  if (!issue || typeof issue !== "object" || issue.pull_request) return false;
  return cleanWishTitle(issue.title).length > 0;
}

function validIso(value, fallback) {
  const date = new Date(value ?? "");
  return Number.isNaN(date.getTime()) ? fallback : date.toISOString();
}

function safeHttps(value) {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

/**
 * Map one GitHub issue to the tiny record the star map needs.
 * GitHub issue bodies are public by design; we still only keep the text we need.
 */
export function toWish(issue, repository) {
  if (!isWishIssue(issue)) return null;

  const number = Number(issue.number);
  if (!Number.isInteger(number) || number <= 0) return null;

  const repo = typeof repository === "string" && REPO_PATTERN.test(repository) ? repository : "";
  const body = typeof issue.body === "string" ? issue.body : "";
  const createdAt = validIso(issue.created_at ?? issue.createdAt, "1970-01-01T00:00:00.000Z");
  const updatedAt = validIso(issue.updated_at ?? issue.updatedAt, createdAt);
  const login = typeof issue.user?.login === "string" ? issue.user.login : "";
  const avatar = safeHttps(issue.user?.avatar_url ?? issue.user?.avatar);

  return {
    id: `issue-${number}`,
    number,
    wish: cleanWishTitle(issue.title),
    note: cleanNote(body),
    author: login || "一位匿名旅人",
    avatar,
    color: readColorChoice(body) || fallbackColor(`issue-${number}`),
    state: issue.state === "closed" ? "closed" : "open",
    createdAt,
    updatedAt,
    url: repo ? `https://github.com/${repo}/issues/${number}` : safeHttps(issue.html_url),
    seed: false,
  };
}

/** Build the prefilled GitHub "new issue" link used by the wishing window. */
export function buildIssueUrl(repository, wish, note, color) {
  if (typeof repository !== "string" || !REPO_PATTERN.test(repository)) {
    throw new Error("A valid GitHub repository (owner/name) is required.");
  }
  const title = cleanWishTitle(wish);
  const cleanColor = COLOR_KEYS.includes(color) ? color : fallbackColor(title);
  const cleanBody = clipText(cleanNote(note, NOTE_TEXT_LIMIT), NOTE_TEXT_LIMIT);
  const marker = `<!-- wishwell:color=${cleanColor} -->`;
  const body = cleanBody ? `${cleanBody}\n\n${marker}` : marker;
  const query = new URLSearchParams({ title, body });
  return `https://github.com/${repository}/issues/new?${query.toString()}`;
}

/** Validate wishes read back from localStorage; a browser is not always honest. */
export function parseLocalWishes(raw) {
  let parsed;
  try {
    parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];

  const seen = new Set();
  const wishes = [];
  for (const item of parsed.slice(-LOCAL_WISH_LIMIT)) {
    if (!item || typeof item !== "object") continue;
    const id = typeof item.id === "string" ? item.id.slice(0, 80) : "";
    const wish = cleanWishTitle(item.wish);
    if (!id.startsWith("local-") || seen.has(id) || !wish || textLength(wish) > 200) continue;
    seen.add(id);
    wishes.push({
      id,
      number: null,
      wish,
      note: clipText(cleanNote(item.note), NOTE_TEXT_LIMIT),
      author: "今夜的你",
      avatar: null,
      color: COLOR_KEYS.includes(item.color) ? item.color : fallbackColor(id),
      state: "open",
      createdAt: validIso(item.createdAt, new Date().toISOString()),
      updatedAt: validIso(item.updatedAt ?? item.createdAt, new Date().toISOString()),
      url: null,
      seed: false,
      local: true,
    });
  }
  return wishes;
}

/** Keep only plausible stars from a generated wishes.json payload. */
export function normalizeWishList(items, { seed = false, local = false } = {}) {
  if (!Array.isArray(items)) return [];
  const seen = new Set();
  const result = [];
  // Nights may grow long. If a repository somehow gathers thousands of
  // wishes, keep the newest ones (the generator writes them oldest first).
  for (const item of items.slice(-2000)) {
    if (!item || typeof item !== "object") continue;
    const wish = cleanWishTitle(item.wish ?? item.title);
    const id = typeof item.id === "string" ? item.id.slice(0, 80) : "";
    if (!id || seen.has(id) || !wish) continue;
    seen.add(id);
    const number = Number.isInteger(item.number) ? item.number : null;
    const createdAt = validIso(item.createdAt ?? item.created_at, new Date().toISOString());
    result.push({
      id,
      number,
      wish,
      note: clipText(cleanNote(item.note ?? ""), STORED_NOTE_LIMIT),
      author: typeof item.author === "string" && item.author ? item.author.slice(0, 100) : "一位匿名旅人",
      avatar: safeHttps(item.avatar),
      color: COLOR_KEYS.includes(item.color) ? item.color : fallbackColor(id),
      state: item.state === "closed" ? "closed" : "open",
      createdAt,
      updatedAt: validIso(item.updatedAt ?? item.createdAt, createdAt),
      url: safeHttps(item.url),
      seed: Boolean(item.seed ?? seed),
      local: Boolean(item.local ?? local),
    });
  }
  return result;
}

/**
 * Keep the night readable: opening wishes stay, and only the newest room
 * keeps a fixed place in the sky. Older non-seed wishes become meteors —
 * they are still in the atlas, but only flash across the canvas now and then.
 */
export function splitSkyStars(wishes, limit = SKY_STAR_LIMIT) {
  const list = Array.isArray(wishes)
    ? wishes.filter((wish) => wish && typeof wish === "object")
    : [];
  const seen = new Set();
  const unique = [];
  for (const wish of list) {
    const id = String(wish.id ?? "");
    if (!id || seen.has(id)) continue;
    seen.add(id);
    unique.push(wish);
  }

  const seeds = unique.filter((wish) => wish.seed);
  const others = unique.filter((wish) => !wish.seed);
  const capacity = Math.max(0, Math.floor(Number(limit)) || 0);
  const room = Math.max(0, capacity - seeds.length);
  const newest = others
    .slice()
    .sort((left, right) => {
      const leftTime = Date.parse(left.createdAt);
      const rightTime = Date.parse(right.createdAt);
      const delta =
        (Number.isFinite(rightTime) ? rightTime : 0) -
        (Number.isFinite(leftTime) ? leftTime : 0);
      return delta !== 0 ? delta : String(right.id).localeCompare(String(left.id));
    })
    .slice(0, room);
  const kept = new Set(newest.map((wish) => wish.id));
  return {
    lit: unique.filter((wish) => wish.seed || kept.has(wish.id)),
    meteors: others.filter((wish) => !kept.has(wish.id)),
  };
}

/** Derive "owner/repo" for project pages when no explicit repository is supplied. */
export function inferGitHubRepo(locationLike) {
  const host = String(locationLike?.hostname ?? "");
  if (!/(^|\.)github\.io$/i.test(host)) return "";
  const owner = host.split(".")[0];
  if (!owner) return "";
  const first = String(locationLike?.pathname ?? "").split("/").filter(Boolean)[0] ?? "";
  if (!first || first.endsWith(".html")) return `${owner}/${owner}.github.io`;
  return `${owner}/${first}`;
}

/**
 * A star's shareable address lives in the URL fragment, e.g. #star=issue-12.
 * Keeping it in the fragment means static hosting never needs to understand it.
 */
export function starLinkHash(id) {
  const clean = String(id ?? "").trim();
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(clean)) return "";
  return `#star=${encodeURIComponent(clean)}`;
}

/** Read the wish id from a URL hash. Anything malformed simply means "no star". */
export function starIdFromHash(hash) {
  const raw = String(hash ?? "").replace(/^#/, "");
  if (!raw) return null;
  let params;
  try {
    params = new URLSearchParams(raw);
  } catch {
    return null;
  }
  const id = params.get("star");
  return id && /^[A-Za-z0-9_-]{1,80}$/.test(id) ? id : null;
}

function encodeBase64Url(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function decodeBase64Url(text) {
  const normalized = text.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  return new TextDecoder().decode(Uint8Array.from(binary, (character) => character.charCodeAt(0)));
}

/** Encode a wish into a compact, URL-fragment-safe token for a portable star. */
export function encodeGuestWish(wish) {
  if (!wish || typeof wish !== "object") return "";
  const text = clipText(cleanWishTitle(wish.wish), WISH_TEXT_LIMIT);
  if (!text) return "";
  const note = clipText(cleanNote(wish.note, NOTE_TEXT_LIMIT), NOTE_TEXT_LIMIT);
  const color = COLOR_KEYS.includes(wish.color) ? wish.color : fallbackColor(`guest:${text}`);
  return encodeBase64Url(JSON.stringify({ v: 1, w: text, n: note, c: color }));
}

/**
 * Decode a token from #wish=… into an ephemeral star. Nothing is stored on a
 * server: anyone holding the link can see the wish, and it never joins the
 * public GitHub sky unless its author also publishes it there.
 */
export function decodeGuestWish(token) {
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{8,2000}$/.test(token)) return null;
  let data;
  try {
    data = JSON.parse(decodeBase64Url(token));
  } catch {
    return null;
  }
  if (!data || typeof data !== "object" || data.v !== 1) return null;
  const wish = cleanWishTitle(data.w);
  if (!wish || textLength(wish) > WISH_TEXT_LIMIT) return null;
  const note = cleanNote(data.n, NOTE_TEXT_LIMIT);
  const color = COLOR_KEYS.includes(data.c) ? data.c : fallbackColor(`guest:${wish}`);
  const createdAt = new Date().toISOString();
  return {
    id: `guest-${hashString(`${wish}\n${note}\n${color}`).toString(36)}`,
    number: null,
    wish,
    note,
    author: "远方的旅人",
    avatar: null,
    color,
    state: "open",
    createdAt,
    updatedAt: createdAt,
    url: null,
    seed: false,
    local: false,
    guest: true,
  };
}

export function guestWishHash(wish) {
  const token = encodeGuestWish(wish);
  return token ? `#wish=${token}` : "";
}

export function guestWishFromHash(hash) {
  const raw = String(hash ?? "").replace(/^#/, "");
  if (!raw) return null;
  let params;
  try {
    params = new URLSearchParams(raw);
  } catch {
    return null;
  }
  return decodeGuestWish(params.get("wish") ?? "");
}

/**
 * Filter the atlas by status and a gentle, case-insensitive multi-word search.
 * The query looks through the wish, its note, the author and the little tags.
 */
export function filterWishes(items, { query = "", filter = "all" } = {}) {
  if (!Array.isArray(items)) return [];
  const status = ATLAS_FILTERS.includes(filter) ? filter : "all";
  const tokens = String(query ?? "").trim().toLocaleLowerCase().split(/\s+/u).filter(Boolean);

  return items.filter((wish) => {
    if (!wish || typeof wish !== "object") return false;
    if (status === "closed" && wish.state !== "closed") return false;
    if (status === "open" && wish.state === "closed") return false;
    if (!tokens.length) return true;

    const author = String(wish.author ?? "");
    const haystack = [
      wish.wish,
      wish.note,
      author,
      author ? `@${author}` : "",
      wish.state === "closed" ? "已圆满 closed" : "亮着 open",
      wish.seed ? "开井星愿 开井" : "",
      wish.local ? "本地星愿 本地" : "",
      wish.guest ? "远方寄来的星 寄来的 远方" : "",
      wish.meteor ? "流星 meteor" : "",
    ]
      .join("\n")
      .toLocaleLowerCase();
    return tokens.every((token) => haystack.includes(token));
  });
}
