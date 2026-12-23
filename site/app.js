/**
 * 星愿井 — the keeper of the well.
 *
 * Reads the pre-rendered wish data, paints the interactive sky, writes wishes
 * as GitHub issues (or keeps a local preview in this browser), and opens
 * little star letters when a star is touched.
 */

import {
  ATLAS_FILTERS,
  COLOR_KEYS,
  DRAFT_STORAGE_KEY,
  LOCAL_WISH_LIMIT,
  LOCAL_STORAGE_KEY,
  NOTE_TEXT_LIMIT,
  SOUND_STORAGE_KEY,
  WISH_TEXT_LIMIT,
  buildIssueUrl,
  cleanNote,
  cleanWishTitle,
  fallbackColor,
  filterWishes,
  guestWishFromHash,
  guestWishHash,
  hashString,
  inferGitHubRepo,
  normalizeWishList,
  parseLocalWishes,
  resolveSeason,
  splitSkyStars,
  starIdFromHash,
  starLinkHash,
  textLength,
} from "./lib/wishes.js";
import { StarSky } from "./sky.js";

const REPO_PATTERN = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const POLL_INTERVAL = 20_000;

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

const dom = {
  body: document.body,
  canvas: $("#sky"),
  header: $("#site-header"),
  heroCopy: $("#hero-copy"),
  seasonBadge: $("#season-badge"),
  seasonBadgeText: $("#season-badge-text"),
  footer: $(".site-footer"),
  wellScene: $("#well-scene"),
  wellMouth: $("#well-mouth"),
  statText: $("#night-stat-text"),
  navCount: $("#nav-count"),
  repoLink: $("#repo-link"),
  peekBtn: $("#peek-btn"),
  peekLabel: $("#peek-label"),
  toast: $("#toast"),
  soundToggle: $("#sound-toggle"),
  soundLabel: $("#sound-label"),

  atlasOpen: $("#atlas-open"),
  atlasDialog: $("#atlas-dialog"),
  atlasList: $("#atlas-list"),
  atlasSummary: $("#atlas-summary"),
  atlasEmpty: $("#atlas-empty"),
  atlasScroll: $("#atlas-scroll"),
  atlasWish: $("#atlas-wish"),
  localClear: $("#local-clear"),
  localNote: $("#atlas-local-note"),

  wishOpen: $("#wish-open"),
  wishDialog: $("#wish-dialog"),
  wishFormView: $("#wish-form-view"),
  wishHandoff: $("#wish-handoff"),
  wishForm: $("#wish-form"),
  wishInput: $("#wish-input"),
  noteInput: $("#note-input"),
  wishCount: $("#wish-count"),
  noteCount: $("#note-count"),
  wishError: $("#wish-error"),
  noteError: $("#note-error"),
  wishSubmit: $("#wish-submit"),
  wishSubmitLabel: $("#wish-submit-label"),
  wishSubmitGlyph: $("#wish-submit-glyph"),
  wishPublish: $("#wish-publish"),
  wishPublishLabel: $("#wish-publish-label"),
  wishDialogLede: $("#wish-dialog-lede"),
  wishDisclosure: $("#wish-disclosure"),
  handoffBack: $("#handoff-back"),
  handoffTitle: $("#handoff-title"),
  issueLink: $("#issue-link"),

  starDialog: $("#star-dialog"),
  starCard: $("#star-card"),
  starCode: $("#star-code"),
  starWish: $("#star-wish"),
  starNote: $("#star-note"),
  starAvatar: $("#star-avatar"),
  starAuthor: $("#star-author"),
  starDate: $("#star-date"),
  starTags: $("#star-tags"),
  starLink: $("#star-link"),
  starShare: $("#star-share"),
  starShareLabel: $("#star-share-label"),
  starShareStatus: $("#star-share-status"),
  starFootActions: $(".star-foot-actions"),
  starNext: $("#star-next"),

  atlasTools: $("#atlas-tools"),
  atlasSearch: $("#atlas-search"),
  atlasSearchClear: $("#atlas-search-clear"),
  atlasFilters: $("#atlas-filters"),
  atlasEmptyText: $("#atlas-empty-text"),
  atlasResultStatus: $("#atlas-result-status"),
};

const dateFormatter = new Intl.DateTimeFormat("zh-CN", {
  year: "numeric",
  month: "long",
  day: "numeric",
});

const state = {
  data: null,
  repo: "",
  connected: false,
  realWishes: [],
  visible: [],
  localWishes: [],
  seeds: [],
  guestWishes: [],
  skyWishes: [],
  meteors: [],
  meteorIds: new Set(),
  season: "",
  dataUpdatedAt: null,
  activeStarId: null,
  handedOff: false,
  draft: null,
  clearArmed: false,
  clearTimer: 0,
  toastTimer: 0,
  pendingToast: "",
  isRefreshing: false,
  lastFetchAt: 0,
  chime: null,
  atlasQuery: "",
  atlasFilter: "all",
  shareTimer: 0,
};

/* --------------------------------------------------------------------------
   Tiny storage / format helpers
   -------------------------------------------------------------------------- */

function readStorage(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key, value) {
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function removeStorage(key) {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // A locked-down browser may not allow storage at all; the night still works.
  }
}

function readDraft() {
  if (state.draft && typeof state.draft === "object") return state.draft;
  const raw = readStorage(DRAFT_STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    return {
      wish: typeof parsed.wish === "string" ? parsed.wish.slice(0, 500) : "",
      note: typeof parsed.note === "string" ? parsed.note.slice(0, 500) : "",
      color: COLOR_KEYS.includes(parsed.color) ? parsed.color : "gold",
    };
  } catch {
    return null;
  }
}

function saveDraftFromForm() {
  state.draft = {
    wish: dom.wishInput.value,
    note: dom.noteInput.value,
    color: selectedColor(),
  };
  writeStorage(DRAFT_STORAGE_KEY, JSON.stringify(state.draft));
}

function clearDraft() {
  state.draft = null;
  removeStorage(DRAFT_STORAGE_KEY);
}

function selectedColor() {
  const checked = dom.wishForm.querySelector('input[name="color"]:checked');
  return COLOR_KEYS.includes(checked?.value) ? checked.value : "gold";
}

function formatWishDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  try {
    return dateFormatter.format(date);
  } catch {
    return "";
  }
}

function sortedVisible() {
  return [...state.visible].sort((left, right) => {
    const delta = Date.parse(right.createdAt) - Date.parse(left.createdAt);
    return Number.isFinite(delta) && delta !== 0 ? delta : right.id.localeCompare(left.id);
  });
}

function starHashForWish(wish) {
  if (!wish) return "";
  if (wish.local || wish.guest) return guestWishHash(wish);
  return starLinkHash(wish.id);
}

function makeStarUrl(wish) {
  const hash = starHashForWish(wish);
  if (!hash) return "";
  const url = new URL(window.location.href);
  url.search = "";
  url.hash = hash.slice(1);
  return url.href;
}

function rememberStarHash(wish) {
  const hash = starHashForWish(wish);
  if (!hash || window.location.hash === hash) return;
  const url = new URL(window.location.href);
  url.hash = hash.slice(1);
  try {
    window.history.replaceState(window.history.state, "", url.href);
  } catch {
    // Hash updates are a nicety, never a requirement for opening a star.
  }
}

function forgetStarHash() {
  if (!starIdFromHash(window.location.hash) && !guestWishFromHash(window.location.hash)) return;
  const url = new URL(window.location.href);
  url.hash = "";
  try {
    window.history.replaceState(window.history.state, "", url.href);
  } catch {
    // See above: a locked-down frame can still enjoy the letters.
  }
}

async function copyText(text) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // The clipboard permission can be denied; the older route may still work.
  }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.top = "-1000px";
    area.style.opacity = "0";
    document.body.append(area);
    area.select();
    area.setSelectionRange(0, area.value.length);
    const copied = document.execCommand("copy");
    area.remove();
    return copied;
  } catch {
    return false;
  }
}

/* --------------------------------------------------------------------------
   A very small optional bell: Web Audio, no recordings.
   -------------------------------------------------------------------------- */

class StarChime {
  constructor() {
    this.context = null;
    this.master = null;
    this.enabled = false;
  }

  ensureContext() {
    if (this.context) {
      if (this.context.state === "suspended") this.context.resume().catch(() => {});
      return this.context;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    try {
      const context = new AudioCtor();
      const master = context.createGain();
      master.gain.value = 0.34;
      master.connect(context.destination);
      this.context = context;
      this.master = master;
      return context;
    } catch {
      return null;
    }
  }

  tone(frequency, offset, length, level, type = "sine") {
    const context = this.context;
    if (!context || !this.master) return;
    const start = context.currentTime + offset;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, level), start + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    gain.connect(this.master);

    const bell = context.createOscillator();
    bell.type = type;
    bell.frequency.setValueAtTime(frequency, start);
    bell.connect(gain);
    bell.start(start);
    bell.stop(start + length + 0.05);

    // A quiet octave that makes the note feel like a bell rather than a beep.
    const shimmer = context.createOscillator();
    shimmer.type = "sine";
    shimmer.frequency.setValueAtTime(frequency * 2.004, start);
    const shimmerGain = context.createGain();
    shimmerGain.gain.setValueAtTime(0.0001, start);
    shimmerGain.gain.exponentialRampToValueAtTime(Math.max(0.0001, level * 0.22), start + 0.025);
    shimmerGain.gain.exponentialRampToValueAtTime(0.0001, start + length * 0.62);
    shimmer.connect(shimmerGain);
    shimmerGain.connect(this.master);
    shimmer.start(start);
    shimmer.stop(start + length + 0.05);
  }

  playStar(id) {
    if (!this.enabled || !this.ensureContext()) return;
    const notes = [440, 493.88, 554.37, 659.25, 739.99, 880, 987.77, 1108.73];
    const index = hashString(`chime:${id}`) % 5;
    this.tone(notes[index] * 2, 0, 1.1, 0.027);
    this.tone(notes[index + 2] * 2, 0.14, 1.3, 0.016);
  }

  playWish() {
    if (!this.enabled || !this.ensureContext()) return;
    const notes = [587.33, 659.25, 739.99, 880, 1174.66];
    [0, 2, 3, 4].forEach((note, index) => {
      this.tone(notes[note], index * 0.095, 1.25, 0.023);
    });
  }

  playToggle() {
    if (!this.ensureContext()) return;
    this.tone(659.25, 0, 0.8, 0.025);
    this.tone(880, 0.11, 0.9, 0.018);
  }
}

/* --------------------------------------------------------------------------
   Toast
   -------------------------------------------------------------------------- */

function flushToast() {
  if (!state.pendingToast || document.querySelector("dialog[open]")) return;
  const message = state.pendingToast;
  state.pendingToast = "";
  dom.toast.textContent = message;
  dom.toast.classList.add("is-visible");
  window.clearTimeout(state.toastTimer);
  state.toastTimer = window.setTimeout(() => dom.toast.classList.remove("is-visible"), 4400);
}

function announce(message) {
  state.pendingToast = message;
  flushToast();
}

/* --------------------------------------------------------------------------
   The sky and its reserved, readable places
   -------------------------------------------------------------------------- */

function rectObstacle(node, clearance) {
  if (!node) return null;
  const style = window.getComputedStyle(node);
  if (style.display === "none" || style.visibility === "hidden") return null;
  const rect = node.getBoundingClientRect();
  if (rect.width < 1 || rect.height < 1) return null;
  return { x: rect.left, y: rect.top, width: rect.width, height: rect.height, clearance };
}

function gatherObstacles() {
  const obstacles = [];
  const header = rectObstacle(dom.header, 10);
  if (header) obstacles.push(header);
  const hero = rectObstacle(dom.heroCopy, 17);
  if (hero) obstacles.push(hero);
  const footer = rectObstacle(dom.footer, 8);
  if (footer) obstacles.push(footer);
  const hint = rectObstacle(document.querySelector("#sky-hint"), 9);
  if (hint) obstacles.push(hint);

  const well = dom.wellScene.getBoundingClientRect();
  if (well.width > 32 && well.height > 32) {
    // Reserve the stone and the water, not the transparent orbit lines around
    // them: the inlaid ornament can share the sky with a few constellations.
    obstacles.push({
      x: well.left + well.width * 0.065,
      y: well.top + well.height * 0.32,
      width: well.width * 0.87,
      height: well.height * 0.67,
      clearance: 4,
    });
  }
  return obstacles;
}

function getWellOrigin() {
  const rect = dom.wellMouth.getBoundingClientRect();
  return { x: rect.left, y: rect.top };
}

const sky = new StarSky(dom.canvas, {
  getObstacles: gatherObstacles,
  getOrigin: getWellOrigin,
  onSelect: (id) => openStar(id),
});

/* --------------------------------------------------------------------------
   Data → visible sky
   -------------------------------------------------------------------------- */

function validRepository(value) {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  return REPO_PATTERN.test(trimmed) ? trimmed : "";
}

function resolveRepository(data = state.data) {
  const candidates = [
    window.WISHWELL_CONFIG?.repository,
    data?.repo,
    inferGitHubRepo(window.location),
  ];
  for (const candidate of candidates) {
    const repo = validRepository(candidate);
    if (repo) return repo;
  }
  return "";
}

function coerceData(raw) {
  if (!raw || typeof raw !== "object") return null;
  return {
    version: 1,
    repo: typeof raw.repo === "string" ? raw.repo : "",
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : null,
    wishes: Array.isArray(raw.wishes) ? raw.wishes : [],
  };
}

function rebuildVisible() {
  const all = [...state.seeds, ...state.realWishes, ...state.guestWishes, ...state.localWishes];
  const sky = splitSkyStars(all);
  const meteorIds = new Set(sky.meteors.map((wish) => wish.id));
  state.visible = all.map((wish) => (meteorIds.has(wish.id) ? { ...wish, meteor: true } : wish));
  state.skyWishes = state.visible.filter((wish) => !wish.meteor);
  state.meteors = state.visible.filter((wish) => wish.meteor);
  state.meteorIds = meteorIds;
}

function ensureGuestWish(guest) {
  if (!guest) return null;
  const existing = state.guestWishes.find((wish) => wish.id === guest.id);
  if (existing) return existing;
  state.guestWishes = [...state.guestWishes.slice(-11), guest];
  rebuildVisible();
  updateChrome();
  sky.setWishes(state.skyWishes, { initial: false });
  sky.setMeteors(state.meteors, { initial: false });
  syncOpenDialogs();
  return guest;
}

function updateChrome() {
  const count = state.visible.length;
  dom.navCount.textContent = String(count);
  dom.body.dataset.mode = state.connected ? "github" : "local";

  if (state.connected) {
    dom.repoLink.hidden = false;
    dom.repoLink.href = `https://github.com/${state.repo}`;
    dom.repoLink.setAttribute("aria-label", `在 GitHub 查看 ${state.repo}（新标签页）`);
  } else {
    dom.repoLink.hidden = true;
    dom.repoLink.setAttribute("href", "#");
  }

  if (count === 0) {
    dom.statText.textContent = state.connected
      ? "夜空还空着 · 第一颗星等你点亮"
      : "夜空正在醒来 · 本地预览";
  } else if (state.connected) {
    const people = new Set(state.realWishes.map((wish) => wish.author)).size;
    if (state.realWishes.length === 0 && state.localWishes.length === 0 && state.guestWishes.length === 0) {
      dom.statText.textContent = `开井的 ${state.seeds.length} 颗星亮着 · 第一颗真实心愿等你来点`;
    } else if (state.meteors.length) {
      dom.statText.textContent = `此刻，夜空里有 ${count} 颗星亮着 · ${state.meteors.length} 颗化作流星`;
    } else {
      dom.statText.textContent = `此刻，夜空里有 ${count} 颗星亮着${people ? ` · ${people} 位许愿人留下了心愿` : ""}`;
    }
  } else {
    dom.statText.textContent = `此刻，夜空里有 ${count} 颗星亮着${state.meteors.length ? ` · ${state.meteors.length} 颗化作流星` : ""}`;
  }
  dom.peekLabel.textContent = count ? "先听一颗星的心愿" : "翻开星名录";
}

function syncOpenDialogs() {
  if (dom.starDialog.open && state.activeStarId) {
    const current = state.visible.find((wish) => wish.id === state.activeStarId);
    if (!current) {
      dom.starDialog.close();
    } else {
      renderStar(current, { swapping: dom.starCard.classList.contains("is-swapping") });
    }
  }
  if (dom.atlasDialog.open) renderAtlas();
}

function applyVisibleState({ initial = false } = {}) {
  rebuildVisible();
  updateChrome();
  sky.setWishes(state.skyWishes, { initial });
  sky.setMeteors(state.meteors, { initial });
  syncOpenDialogs();
}

function applyData(raw, { initial = false, announceNew = false } = {}) {
  const data = coerceData(raw);
  if (!data) return;

  const previousSignature = JSON.stringify(state.realWishes);
  const previousUpdatedAt = state.dataUpdatedAt;
  const previousRepo = state.repo;
  const previousIds = new Set(state.realWishes.map((wish) => wish.id));
  const previousMeteorIds = new Set(state.meteors.map((wish) => wish.id));

  state.data = data;
  const nextRepo = resolveRepository(data);
  const nextReal = normalizeWishList(data.wishes);
  const nextSignature = JSON.stringify(nextReal);
  const changed =
    initial ||
    previousRepo !== nextRepo ||
    previousSignature !== nextSignature ||
    previousUpdatedAt !== data.updatedAt;

  if (!changed) return;

  const freshStars = nextReal.filter((wish) => !previousIds.has(wish.id));
  state.repo = nextRepo;
  state.connected = Boolean(nextRepo);
  state.realWishes = nextReal;
  state.dataUpdatedAt = data.updatedAt;

  applyVisibleState({ initial });
  syncComposerMode();
  openStarFromLocation();

  if (announceNew && !initial && freshStars.length > 0) {
    const message =
      freshStars.length === 1
        ? "✦ 一颗新的星，亮了。"
        : `✦ 星图更新了，${freshStars.length} 颗新星亮了起来。`;
    const newMeteors = state.meteors.filter((wish) => !previousMeteorIds.has(wish.id)).length;
    announce(newMeteors ? `${message} 有旧星化作流星。` : message);
  }
}

async function refreshFromNetwork({ manual = false } = {}) {
  if (state.isRefreshing) return;
  if (!/^https?:$/.test(window.location.protocol)) return;
  state.isRefreshing = true;
  state.lastFetchAt = Date.now();
  try {
    const url = new URL("data/wishes.json", document.baseURI);
    url.searchParams.set("v", String(Date.now()));
    const response = await fetch(url, { cache: "no-store", headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error(`The sky answered with ${response.status}.`);
    const raw = await response.json();
    applyData(raw, { initial: false, announceNew: true });
  } catch {
    if (manual) announce("夜空暂时没有回信。请稍后再试一次。");
  } finally {
    state.isRefreshing = false;
  }
}

/* --------------------------------------------------------------------------
   Sound toggle
   -------------------------------------------------------------------------- */

function renderSoundUi() {
  const on = Boolean(state.chime?.enabled);
  dom.soundToggle.setAttribute("aria-pressed", String(on));
  dom.soundToggle.setAttribute("aria-label", on ? "关闭星声" : "打开星声");
  dom.soundLabel.textContent = on ? "星声" : "声音";
}

function initSound() {
  state.chime = new StarChime();
  state.chime.enabled = readStorage(SOUND_STORAGE_KEY) === "on";
  renderSoundUi();

  dom.soundToggle.addEventListener("click", () => {
    if (state.chime.enabled) {
      state.chime.enabled = false;
      writeStorage(SOUND_STORAGE_KEY, "off");
      renderSoundUi();
      return;
    }
    state.chime.enabled = true;
    if (!state.chime.ensureContext()) {
      state.chime.enabled = false;
      renderSoundUi();
      announce("这个浏览器暂时听不见星声。");
      return;
    }
    state.chime.playToggle();
    writeStorage(SOUND_STORAGE_KEY, "on");
    renderSoundUi();
  });
}

/* --------------------------------------------------------------------------
   The atlas drawer
   -------------------------------------------------------------------------- */

function createElement(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function updateAtlasFilterButtons(counts, activeFilter) {
  for (const button of $$(".atlas-filter", dom.atlasFilters)) {
    const filter = button.dataset.atlasFilter;
    const active = filter === activeFilter;
    button.setAttribute("aria-pressed", String(active));
    button.classList.toggle("is-active", active);
    const count = button.querySelector(".atlas-filter-count");
    if (count) count.textContent = String(counts[filter] ?? 0);
  }
}

function renderAtlas({ announce = false } = {}) {
  const ordered = sortedVisible();
  const total = ordered.length;
  const activeFilter = ATLAS_FILTERS.includes(state.atlasFilter) ? state.atlasFilter : "all";
  const query = state.atlasQuery;
  const queryMatched = filterWishes(ordered, { query });
  const counts = {
    all: queryMatched.length,
    open: queryMatched.filter((wish) => wish.state !== "closed").length,
    closed: queryMatched.filter((wish) => wish.state === "closed").length,
  };
  const filtered = filterWishes(ordered, { query, filter: activeFilter });
  const narrowing = Boolean(query.trim()) || activeFilter !== "all";
  const count = filtered.length;

  dom.atlasList.replaceChildren();
  for (const wish of filtered) {
    const item = document.createElement("li");
    const button = createElement("button", `atlas-item c-${wish.color}`);
    button.type = "button";
    button.dataset.starId = wish.id;

    const dot = createElement("span", "atlas-dot");
    dot.setAttribute("aria-hidden", "true");
    const copy = createElement("span", "atlas-copy");
    copy.append(createElement("span", "atlas-wish", wish.wish));

    const meta = createElement("span", "atlas-meta");
    meta.append(
      createElement(
        "span",
        "",
        wish.seed || wish.guest ? wish.author : wish.local ? "今夜的你" : `@${wish.author}`,
      ),
    );
    if (wish.seed) meta.append(createElement("span", "atlas-tag", "开井"));
    if (wish.local) meta.append(createElement("span", "atlas-tag atlas-tag--local", "本地"));
    if (wish.guest) meta.append(createElement("span", "atlas-tag atlas-tag--guest", "寄来"));
    if (wish.meteor) meta.append(createElement("span", "atlas-tag atlas-tag--meteor", "流星"));
    if (wish.state === "closed") meta.append(createElement("span", "atlas-tag", "已圆满"));
    copy.append(meta);
    button.append(dot, copy);
    item.append(button);
    dom.atlasList.append(item);
  }

  dom.atlasTools.hidden = total === 0;
  dom.atlasSearchClear.hidden = dom.atlasSearch.value.length === 0;
  dom.atlasList.hidden = count === 0;
  dom.atlasEmpty.hidden = count !== 0;
  let emptyMessage = "没有找到这颗星。";
  if (total === 0) emptyMessage = "夜空还空着，第一颗星等你点亮。";
  else if (query.trim()) emptyMessage = "没有找到这颗星，换个词试试看。";
  else if (activeFilter === "closed") emptyMessage = "今夜还没有圆满的星。";
  else if (activeFilter === "open") emptyMessage = "没有还亮着的星。";
  dom.atlasEmptyText.textContent = emptyMessage;
  const meteorBit = state.meteors.length ? `，${state.meteors.length} 颗化作流星` : "";
  let summaryText;
  if (total === 0) {
    summaryText = "还没有星星入册。";
  } else if (narrowing) {
    summaryText = `共 ${total} 颗星 · 当前筛出 ${count} 颗`;
  } else if (
    state.connected &&
    state.realWishes.length === 0 &&
    state.localWishes.length === 0 &&
    state.guestWishes.length === 0
  ) {
    summaryText = `开井的 ${state.seeds.length} 颗星先亮着 · 等第一颗真实心愿入册`;
  } else if (state.connected) {
    const localBit = state.localWishes.length ? `，${state.localWishes.length} 颗只在此浏览器` : "";
    const guestBit = state.guestWishes.length ? `，${state.guestWishes.length} 颗从链接寄来` : "";
    summaryText = `共 ${total} 颗星 · ${state.realWishes.length} 颗来自 GitHub，${state.seeds.length} 颗是开井星愿${localBit}${guestBit}${meteorBit}`;
  } else {
    const guestBit = state.guestWishes.length ? `，${state.guestWishes.length} 颗从链接寄来` : "";
    summaryText = `本地夜空 · 共 ${total} 颗星，其中 ${state.seeds.length} 颗是开井星愿${guestBit}${meteorBit}`;
  }
  dom.atlasSummary.textContent = summaryText;
  updateAtlasFilterButtons(counts, activeFilter);

  dom.localClear.hidden = state.localWishes.length === 0;
  dom.localClear.textContent = state.clearArmed
    ? "再点一次，真的清空"
    : `清空本地星愿（${state.localWishes.length}）`;
  dom.localNote.hidden = state.localWishes.length === 0;
  if (announce) {
    dom.atlasResultStatus.textContent = `当前有 ${count} 颗星，共 ${total} 颗。`;
  }
}

function openAtlas() {
  state.clearArmed = false;
  window.clearTimeout(state.clearTimer);
  state.atlasQuery = "";
  state.atlasFilter = "all";
  dom.atlasSearch.value = "";
  dom.atlasResultStatus.textContent = "";
  renderAtlas();
  if (!dom.atlasDialog.open) dom.atlasDialog.showModal();
  dom.atlasScroll.scrollTop = 0;
}

function initAtlas() {
  dom.atlasOpen.addEventListener("click", openAtlas);
  dom.atlasList.addEventListener("click", (event) => {
    const button = event.target.closest("[data-star-id]");
    if (button) openStar(button.dataset.starId);
  });
  dom.atlasSearch.addEventListener("input", () => {
    state.atlasQuery = dom.atlasSearch.value;
    renderAtlas({ announce: true });
    dom.atlasScroll.scrollTop = 0;
  });
  dom.atlasSearch.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !dom.atlasSearch.value) return;
    event.preventDefault();
    event.stopPropagation();
    dom.atlasSearch.value = "";
    state.atlasQuery = "";
    renderAtlas({ announce: true });
    dom.atlasScroll.scrollTop = 0;
  });
  dom.atlasSearchClear.addEventListener("click", () => {
    dom.atlasSearch.value = "";
    state.atlasQuery = "";
    renderAtlas({ announce: true });
    dom.atlasScroll.scrollTop = 0;
    dom.atlasSearch.focus();
  });
  dom.atlasFilters.addEventListener("click", (event) => {
    const button = event.target.closest("[data-atlas-filter]");
    if (!button) return;
    const nextFilter = button.dataset.atlasFilter;
    if (!ATLAS_FILTERS.includes(nextFilter)) return;
    state.atlasFilter = nextFilter;
    renderAtlas({ announce: true });
    dom.atlasScroll.scrollTop = 0;
  });
  dom.atlasWish.addEventListener("click", openWishComposer);
  dom.localClear.addEventListener("click", () => {
    if (!state.localWishes.length) return;
    if (!state.clearArmed) {
      state.clearArmed = true;
      renderAtlas();
      window.clearTimeout(state.clearTimer);
      state.clearTimer = window.setTimeout(() => {
        state.clearArmed = false;
        if (dom.atlasDialog.open) renderAtlas();
      }, 3600);
      return;
    }
    state.clearArmed = false;
    window.clearTimeout(state.clearTimer);
    state.localWishes = [];
    removeStorage(LOCAL_STORAGE_KEY);
    applyVisibleState();
    announce("本地的星愿已经清空。");
  });
}

/* --------------------------------------------------------------------------
   Star letters
   -------------------------------------------------------------------------- */

function starCode(wish) {
  if (wish.guest) return `${wish.meteor ? "流星" : "远方的星"} · 从链接寄来`;
  if (wish.local) return `${wish.meteor ? "流星" : "本地星愿"} · 只属于今夜`;
  if (wish.seed) return `开井星愿 · No. ${wish.id.replace(/^seed-/, "")}`;
  return `${wish.meteor ? "流星" : "星笺"} · No. ${String(wish.number ?? "?").padStart(4, "0")}`;
}

function starAuthorName(wish) {
  if (wish.guest) return wish.author;
  if (wish.seed) return wish.author;
  if (wish.local) return "今夜的你";
  return `@${wish.author}`;
}

function avatarInitial(wish) {
  if (wish.local) return "你";
  const chars = Array.from(String(wish.author ?? "").trim());
  return chars.length ? chars[0].toUpperCase() : "✦";
}

function renderStarAvatar(wish) {
  const fallback = createElement("span", "", avatarInitial(wish));
  dom.starAvatar.replaceChildren(fallback);
  if (!wish.avatar || !/^https:\/\//i.test(wish.avatar)) return;
  const image = new Image();
  image.alt = "";
  image.decoding = "async";
  image.loading = "lazy";
  image.referrerPolicy = "no-referrer";
  image.addEventListener("load", () => fallback.remove(), { once: true });
  image.addEventListener("error", () => image.remove(), { once: true });
  image.src = wish.avatar;
  dom.starAvatar.append(image);
}

function resetStarShareFeedback() {
  window.clearTimeout(state.shareTimer);
  state.shareTimer = 0;
  dom.starShare.classList.remove("is-copied", "is-failed");
  dom.starShare.removeAttribute("aria-busy");
  dom.starShareLabel.textContent = "复制链接";
  dom.starShare.setAttribute("aria-label", "复制这颗星的分享链接");
  dom.starShareStatus.textContent = "";
}

async function shareActiveStar() {
  if (dom.starShare.getAttribute("aria-busy") === "true") return;
  const wish = state.visible.find((candidate) => candidate.id === state.activeStarId);
  if (!wish) return;
  const link = makeStarUrl(wish);
  if (!link) return;

  const starId = wish.id;
  window.clearTimeout(state.shareTimer);
  dom.starShare.setAttribute("aria-busy", "true");
  const copied = await copyText(link);
  if (state.activeStarId !== starId) return;

  dom.starShare.removeAttribute("aria-busy");
  dom.starShare.classList.toggle("is-copied", copied);
  dom.starShare.classList.toggle("is-failed", !copied);
  dom.starShareLabel.textContent = copied ? "已复制链接" : "请复制地址栏";
  dom.starShare.setAttribute(
    "aria-label",
    copied ? "分享链接已复制" : "复制失败，请从地址栏复制链接",
  );
  dom.starShareStatus.textContent = copied
    ? "星笺链接已复制，可以寄给朋友了。"
    : "没能自动复制，请从地址栏复制链接。";
  state.shareTimer = window.setTimeout(resetStarShareFeedback, 2800);
}

function renderStar(wish, { swapping = false } = {}) {
  resetStarShareFeedback();
  dom.starCard.className = `star-card c-${wish.color}${swapping ? " is-swapping" : ""}`;
  dom.starCode.textContent = starCode(wish);
  dom.starWish.textContent = wish.wish;
  dom.starAuthor.textContent = starAuthorName(wish);
  dom.starDate.textContent = formatWishDate(wish.createdAt);
  if (wish.note) {
    dom.starNote.hidden = false;
    dom.starNote.textContent = wish.note;
  } else {
    dom.starNote.hidden = true;
    dom.starNote.textContent = "";
  }
  renderStarAvatar(wish);

  const tags = [];
  if (wish.seed) tags.push("开井星愿");
  if (wish.guest) tags.push("远方寄来的星");
  if (wish.local) tags.push("本地星愿");
  if (wish.meteor) tags.push("流星");
  if (wish.state === "closed") tags.push("已圆满");
  dom.starTags.replaceChildren(
    ...tags.map((text) => createElement("span", "star-tag", text)),
  );

  if (wish.url) {
    dom.starLink.hidden = false;
    dom.starLink.href = wish.url;
  } else {
    dom.starLink.hidden = true;
    dom.starLink.removeAttribute("href");
  }
  const hasOtherStars = state.visible.length > 1;
  dom.starShare.hidden = false;
  dom.starNext.hidden = !hasOtherStars;
  dom.starFootActions.hidden = false;
}

function openStar(id, { swapping = false, updateHash = true, sound = true } = {}) {
  const wish = state.visible.find((candidate) => candidate.id === id);
  if (!wish) return false;
  if (dom.atlasDialog.open) dom.atlasDialog.close();
  const reuse = dom.starDialog.open;
  state.activeStarId = id;

  if (!reuse) {
    dom.starCard.classList.remove("is-swapping");
    renderStar(wish);
    dom.starDialog.showModal();
  } else {
    dom.starCard.classList.remove("is-swapping");
    void dom.starCard.offsetWidth;
    renderStar(wish, { swapping });
  }
  if (updateHash) rememberStarHash(wish);
  if (sound) state.chime.playStar(id);
  return true;
}

function openStarFromLocation() {
  const guest = guestWishFromHash(window.location.hash);
  const id = guest ? guest.id : starIdFromHash(window.location.hash);
  if (!id) return false;
  if (dom.wishDialog.open || dom.atlasDialog.open) return false;
  if (guest) ensureGuestWish(guest);
  if (dom.starDialog.open && state.activeStarId === id) return true;
  return openStar(id, { updateHash: false, sound: false });
}

function handleStarHashChange() {
  const guest = guestWishFromHash(window.location.hash);
  const id = guest ? guest.id : starIdFromHash(window.location.hash);
  if (!id) {
    if (dom.starDialog.open) dom.starDialog.close();
    return;
  }
  if (dom.wishDialog.open || dom.atlasDialog.open) return;
  if (guest) ensureGuestWish(guest);
  if (dom.starDialog.open && state.activeStarId === id) return;
  openStar(id, { updateHash: false, sound: false, swapping: dom.starDialog.open });
}

function initStarDialog() {
  dom.starShare.addEventListener("click", shareActiveStar);
  dom.starNext.addEventListener("click", () => {
    const ordered = sortedVisible();
    if (ordered.length < 2) return;
    const index = ordered.findIndex((wish) => wish.id === state.activeStarId);
    const next = ordered[(index + 1) % ordered.length];
    if (next) openStar(next.id, { swapping: true });
  });
}

/* --------------------------------------------------------------------------
   Wishing window
   -------------------------------------------------------------------------- */

function setFieldError(input, node, message) {
  node.textContent = message;
  if (message) input.setAttribute("aria-invalid", "true");
  else input.removeAttribute("aria-invalid");
}

function updateComposerCounts() {
  const wishLength = textLength(dom.wishInput.value);
  const noteLength = textLength(dom.noteInput.value);
  dom.wishCount.textContent = `${wishLength} / ${WISH_TEXT_LIMIT}`;
  dom.noteCount.textContent = `${noteLength} / ${NOTE_TEXT_LIMIT}`;
  dom.wishCount.classList.toggle("is-near", wishLength >= 48 && wishLength <= WISH_TEXT_LIMIT);
  dom.wishCount.classList.toggle("is-over", wishLength > WISH_TEXT_LIMIT);
  dom.noteCount.classList.toggle("is-near", noteLength >= 96 && noteLength <= NOTE_TEXT_LIMIT);
  dom.noteCount.classList.toggle("is-over", noteLength > NOTE_TEXT_LIMIT);
}

function populateComposerFromDraft() {
  const draft = readDraft();
  dom.wishInput.value = draft?.wish ?? "";
  dom.noteInput.value = draft?.note ?? "";
  const color = COLOR_KEYS.includes(draft?.color) ? draft.color : "gold";
  for (const input of $$('input[name="color"]', dom.wishForm)) {
    input.checked = input.value === color;
  }
  setFieldError(dom.wishInput, dom.wishError, "");
  setFieldError(dom.noteInput, dom.noteError, "");
  updateComposerCounts();
}

function syncComposerMode() {
  if (state.connected) {
    dom.wishDialogLede.textContent =
      "写下来。不登录也能立刻点亮一颗星；想让它留在公共星图里，再用 GitHub 发布。";
    dom.wishDisclosure.textContent =
      "不登录：只保存在这个浏览器里，并生成一条可分享的星笺链接，朋友打开链接也能看见。用 GitHub 发布：需要一个 GitHub 账号，公开发布在星图与星名录，约一分钟亮起。";
    dom.wishSubmitLabel.textContent = "不登录，直接点亮";
    dom.wishSubmitGlyph.textContent = "↓";
    dom.wishPublish.hidden = false;
  } else {
    dom.wishDialogLede.textContent =
      "先试着许个愿吧。在这里，它会立刻成为一颗只属于你的星。";
    dom.wishDisclosure.textContent =
      "本地预览：心愿只保存在这个浏览器里，不会被上传。点开它复制星笺链接，朋友也能看到你写下的这句话。";
    dom.wishSubmitLabel.textContent = "投进井里";
    dom.wishSubmitGlyph.textContent = "↓";
    dom.wishPublish.hidden = true;
  }
}

function openWishComposer() {
  if (dom.wishDialog.open) return;
  if (dom.atlasDialog.open) dom.atlasDialog.close();
  state.handedOff = false;
  dom.wishFormView.hidden = false;
  dom.wishHandoff.hidden = true;
  dom.handoffBack.hidden = false;
  syncComposerMode();
  populateComposerFromDraft();
  dom.wishDialog.showModal();
  requestAnimationFrame(() => {
    if (dom.wishDialog.open && dom.wishHandoff.hidden) {
      dom.wishInput.focus({ preventScroll: true });
    }
  });
}

function validateComposer() {
  const wish = cleanWishTitle(dom.wishInput.value);
  const note = cleanNote(dom.noteInput.value, 1000);
  const wishLength = textLength(wish);
  const noteLength = textLength(note);

  let wishMessage = "";
  if (!wish) wishMessage = "还没写下心愿呢。一句话就好。";
  else if (wishLength > WISH_TEXT_LIMIT) {
    wishMessage = `心愿有 ${wishLength} 个字，最多 ${WISH_TEXT_LIMIT} 个字。再把它收短一点吧。`;
  }
  let noteMessage = "";
  if (noteLength > NOTE_TEXT_LIMIT) {
    noteMessage = `附言有 ${noteLength} 个字，最多 ${NOTE_TEXT_LIMIT} 个字。`;
  }

  setFieldError(dom.wishInput, dom.wishError, wishMessage);
  setFieldError(dom.noteInput, dom.noteError, noteMessage);
  if (wishMessage) {
    dom.wishInput.focus();
    return null;
  }
  if (noteMessage) {
    dom.noteInput.focus();
    return null;
  }
  return { wish, note, color: selectedColor() };
}

function showHandoff() {
  dom.wishFormView.hidden = true;
  dom.wishHandoff.hidden = false;
  state.handedOff = true;
  dom.handoffTitle.focus({ preventScroll: true });
}

function submitToGitHub(values) {
  let url;
  try {
    url = buildIssueUrl(state.repo, values.wish, values.note, values.color);
  } catch {
    setFieldError(dom.wishInput, dom.wishError, "还没找到你的 GitHub 仓库，请稍后再试。");
    return;
  }
  dom.issueLink.href = url;
  showHandoff();
  const opened = window.open(url, "_blank", "noopener,noreferrer");
  if (opened) {
    try {
      opened.opener = null;
    } catch {
      // Cross-origin handles can be picky; the fallback link is still right there.
    }
  }
}

function submitLocalWish(values) {
  const now = new Date();
  const random = (globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2))
    .replace(/-/g, "")
    .slice(0, 10);
  const id = `local-${now.getTime().toString(36)}-${random}`;
  const wish = {
    id,
    number: null,
    wish: values.wish,
    note: values.note,
    author: "今夜的你",
    avatar: null,
    color: COLOR_KEYS.includes(values.color) ? values.color : fallbackColor(id),
    state: "open",
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    url: null,
    seed: false,
    local: true,
  };

  const previousMeteorIds = new Set(state.meteors.map((item) => item.id));
  const next = [...state.localWishes, wish].slice(-LOCAL_WISH_LIMIT);
  const stored = writeStorage(LOCAL_STORAGE_KEY, JSON.stringify(next));
  state.localWishes = next;
  clearDraft();
  dom.wishDialog.close();
  applyVisibleState();
  state.chime.playWish();
  const newMeteors = state.meteors.filter((item) => !previousMeteorIds.has(item.id)).length;
  announce(
    `${stored
      ? "✦ 你的星亮了。它留在这个浏览器里；复制链接可以让朋友看见。"
      : "✦ 你的星亮了——只是这个浏览器没记住它。"}${newMeteors ? " 有旧星化作流星。" : ""}`,
  );
}

function initWishComposer() {
  dom.wishOpen.addEventListener("click", openWishComposer);
  dom.handoffBack.addEventListener("click", () => {
    dom.wishHandoff.hidden = true;
    dom.wishFormView.hidden = false;
    state.handedOff = false;
    saveDraftFromForm();
    dom.wishInput.focus({ preventScroll: true });
  });

  dom.wishInput.addEventListener("input", () => {
    setFieldError(dom.wishInput, dom.wishError, "");
    updateComposerCounts();
    saveDraftFromForm();
  });
  dom.noteInput.addEventListener("input", () => {
    setFieldError(dom.noteInput, dom.noteError, "");
    updateComposerCounts();
    saveDraftFromForm();
  });
  dom.wishForm.addEventListener("change", (event) => {
    if (event.target.matches('input[name="color"]')) saveDraftFromForm();
  });
  dom.wishForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const values = validateComposer();
    if (!values) return;
    submitLocalWish(values);
  });
  dom.wishPublish.addEventListener("click", () => {
    const values = validateComposer();
    if (values && state.connected) submitToGitHub(values);
  });
}

/* --------------------------------------------------------------------------
   Chrome / focus
   -------------------------------------------------------------------------- */

function initDialogChrome() {
  for (const button of $$("[data-close-dialog]")) {
    button.addEventListener("click", () => {
      button.closest("dialog")?.close();
    });
  }
  for (const dialog of [dom.wishDialog, dom.starDialog, dom.atlasDialog]) {
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) dialog.close();
    });
    dialog.addEventListener("close", () => {
      if (dialog === dom.starDialog) {
        state.activeStarId = null;
        forgetStarHash();
      }
      if (dialog === dom.wishDialog) {
        if (state.handedOff) {
          state.handedOff = false;
          clearDraft();
        }
        dom.wishFormView.hidden = false;
        dom.wishHandoff.hidden = true;
      }
      if (dialog === dom.atlasDialog) {
        state.clearArmed = false;
        window.clearTimeout(state.clearTimer);
      }
      window.setTimeout(flushToast, 90);
    });
  }
}

function initPeek() {
  dom.peekBtn.addEventListener("click", () => {
    if (!state.visible.length) {
      openAtlas();
      return;
    }
    const wish = state.visible[Math.floor(Math.random() * state.visible.length)];
    openStar(wish.id);
  });
}

/* --------------------------------------------------------------------------
   Boot
   -------------------------------------------------------------------------- */

function readInitialData() {
  const raw = window.WISHWELL_DATA;
  if (!raw || typeof raw !== "object") {
    return { version: 1, repo: "", updatedAt: null, wishes: [] };
  }
  return {
    version: 1,
    repo: typeof raw.repo === "string" ? raw.repo : "",
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : null,
    wishes: Array.isArray(raw.wishes) ? raw.wishes : [],
  };
}

function initSeason() {
  const season = resolveSeason(new Date(), window.location.search);
  state.season = season;
  const active = season === "christmas" || season === "newyear";
  dom.seasonBadge.hidden = !active;
  if (active) {
    dom.body.dataset.season = season;
    dom.seasonBadgeText.textContent =
      season === "christmas"
        ? "圣诞限定 · 今夜有雪，也许个愿吧"
        : "元旦限定 · 把新年的第一个心愿放进井里";
  } else {
    delete dom.body.dataset.season;
  }
  sky.setSeason(active ? season : "");
}

function init() {
  state.seeds = normalizeWishList(
    Array.isArray(window.WISHWELL_SEEDS) ? window.WISHWELL_SEEDS : [],
    { seed: true },
  );
  state.localWishes = parseLocalWishes(readStorage(LOCAL_STORAGE_KEY));
  state.guestWishes = [];
  const initialGuest = guestWishFromHash(window.location.hash);
  if (initialGuest) state.guestWishes = [initialGuest];
  state.draft = readDraft();

  initSound();
  initDialogChrome();
  initAtlas();
  initStarDialog();
  initWishComposer();
  initPeek();
  window.addEventListener("hashchange", handleStarHashChange);

  sky.mount();
  initSeason();
  applyData(readInitialData(), { initial: true });

  if (document.fonts?.ready) {
    document.fonts.ready.then(() => sky.relayout()).catch(() => {});
  }

  if (/^https?:$/.test(window.location.protocol)) {
    window.setInterval(() => {
      if (document.visibilityState === "visible") refreshFromNetwork();
    }, POLL_INTERVAL);
    window.setTimeout(() => refreshFromNetwork(), 1800);
  }

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    flushToast();
    if (Date.now() - state.lastFetchAt > 4000) refreshFromNetwork();
  });

  if (new URLSearchParams(window.location.search).has("debug")) {
    window.__wishwell = { state, sky };
  }
}

init();
