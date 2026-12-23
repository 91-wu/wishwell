import assert from "node:assert/strict";
import test from "node:test";

import {
  COLOR_KEYS,
  LOCAL_WISH_LIMIT,
  NOTE_TEXT_LIMIT,
  SKY_STAR_LIMIT,
  buildIssueUrl,
  cleanNote,
  cleanWishTitle,
  decodeGuestWish,
  encodeGuestWish,
  fallbackColor,
  filterWishes,
  guestWishFromHash,
  guestWishHash,
  inferGitHubRepo,
  isWishIssue,
  normalizeWishList,
  parseLocalWishes,
  readColorChoice,
  resolveSeason,
  starIdFromHash,
  starLinkHash,
  splitSkyStars,
  textLength,
  toWish,
} from "../site/lib/wishes.js";

const REPO = "alice/wishwell";

function makeIssue(overrides = {}) {
  return {
    number: 7,
    title: "愿今晚有一盏灯为你亮着。",
    body: "也愿晚归的人一路有风。\n\n<!-- wishwell:color=tide -->",
    state: "open",
    created_at: "2026-12-01T10:00:00Z",
    updated_at: "2026-12-01T10:00:00Z",
    html_url: "https://github.com/alice/wishwell/issues/7",
    user: {
      login: "alice",
      avatar_url: "https://avatars.githubusercontent.com/u/1?v=4",
    },
    ...overrides,
  };
}

test("issue titles become gentle, single-line wishes", () => {
  assert.equal(cleanWishTitle("许愿：愿今夜有好梦。"), "愿今夜有好梦。");
  assert.equal(cleanWishTitle("【许愿】  愿风从南方来。 "), "愿风从南方来。");
  assert.equal(cleanWishTitle("[星愿]\n 第一行　第二行"), "第一行 第二行");
  assert.equal(cleanWishTitle("wish: a quiet morning"), "a quiet morning");
  assert.equal(cleanWishTitle("许愿："), "");
  assert.equal(cleanWishTitle("   \n\t "), "");
});

test("the last valid colour marker wins and invalid choices are ignored", () => {
  assert.equal(readColorChoice("note\n<!-- wishwell:color=rose -->"), "rose");
  assert.equal(
    readColorChoice("<!-- wishwell:color=rose -->\n<!-- wishwell:color=GOLD -->"),
    "gold",
  );
  assert.equal(readColorChoice("<!-- wishwell:color=chartreuse -->"), "");
  assert.equal(readColorChoice("no markers here"), "");
  assert.equal(readColorChoice(null), "");
});

test("notes lose editorial comments, keep paragraphs, and respect their limit", () => {
  const raw = "第一行 🌙\n\n\n\n<!-- private scaffolding -->第二段  \n";
  assert.equal(cleanNote(raw), "第一行 🌙\n\n第二段");
  assert.equal(cleanNote("<!---->"), "");
  assert.equal(cleanNote("x".repeat(100), 20), `${"x".repeat(19)}…`);
  assert.equal(textLength("🌙愿"), 2);
});

test("a GitHub issue maps to one small, safe star record", () => {
  const wish = toWish(makeIssue(), REPO);
  assert.deepEqual(wish, {
    id: "issue-7",
    number: 7,
    wish: "愿今晚有一盏灯为你亮着。",
    note: "也愿晚归的人一路有风。",
    author: "alice",
    avatar: "https://avatars.githubusercontent.com/u/1?v=4",
    color: "tide",
    state: "open",
    createdAt: "2026-12-01T10:00:00.000Z",
    updatedAt: "2026-12-01T10:00:00.000Z",
    url: "https://github.com/alice/wishwell/issues/7",
    seed: false,
  });
  assert.equal(toWish(makeIssue({ state: "closed" }), REPO).state, "closed");
  assert.equal(toWish(makeIssue({ title: "许愿：" }), REPO), null);
  assert.equal(toWish(makeIssue({ pull_request: { url: "https://example.test" } }), REPO), null);
  assert.equal(isWishIssue({ title: "你好", number: 2 }), true);
  assert.equal(isWishIssue({ title: "你好", pull_request: {} }), false);
});

test("issues without a chosen colour get a stable colour from the palette", () => {
  const wish = toWish(makeIssue({ number: 12, body: "no marker" }), REPO);
  assert.equal(wish.color, fallbackColor("issue-12"));
  assert.ok(COLOR_KEYS.includes(wish.color));
  assert.equal(fallbackColor("issue-12"), fallbackColor("issue-12"));
  assert.ok(COLOR_KEYS.includes(fallbackColor("another seed")));
});

test("the prefilled issue link carries the wish, note and colour marker", () => {
  const title = "  愿今夜有好梦。\n愿星星记得回家的路。 ";
  const url = buildIssueUrl(REPO, title, "一句附言。", "rose");
  const parsed = new URL(url);
  assert.equal(parsed.origin + parsed.pathname, "https://github.com/alice/wishwell/issues/new");
  assert.equal(parsed.searchParams.get("title"), "愿今夜有好梦。 愿星星记得回家的路。");
  const body = parsed.searchParams.get("body");
  assert.equal(readColorChoice(body), "rose");
  assert.equal(cleanNote(body), "一句附言。");
  assert.equal(body.endsWith("<!-- wishwell:color=rose -->"), true);

  const withoutNote = new URL(buildIssueUrl(REPO, "只写心愿。", "", "dusk"));
  assert.equal(withoutNote.searchParams.get("body"), "<!-- wishwell:color=dusk -->");
  assert.throws(() => buildIssueUrl("not-a-repository", "x", "", "gold"), /valid GitHub repository/);
});

test("local wishes read back defensively from browser storage", () => {
  const raw = JSON.stringify([
    {
      id: "local-abc-123",
      wish: "愿这个浏览器记得这个愿望。",
      note: "<b>只当文字</b>\n<!-- wishwell:color=gold -->",
      color: "chartreuse",
      createdAt: "2026-12-20T00:00:00Z",
      url: "javascript:alert(1)",
      avatar: "javascript:alert(1)",
    },
    { id: "issue-9", wish: "这不是本地的。" },
    { id: "local-empty", wish: "许愿：" },
    { id: "local-abc-123", wish: "重复的编号。" },
    "not an object",
  ]);
  const parsed = parseLocalWishes(raw);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].local, true);
  assert.equal(parsed[0].url, null);
  assert.equal(parsed[0].avatar, null);
  assert.equal(parsed[0].author, "今夜的你");
  assert.equal(parsed[0].note, "<b>只当文字</b>");
  assert.ok(COLOR_KEYS.includes(parsed[0].color));
  assert.deepEqual(parseLocalWishes("this is not json"), []);
  assert.deepEqual(parseLocalWishes({ nope: true }), []);

  const many = Array.from({ length: LOCAL_WISH_LIMIT + 7 }, (_, index) => ({
    id: `local-bulk-${index}`,
    wish: `第 ${index} 颗本地星。`,
  }));
  const bounded = parseLocalWishes(many);
  assert.equal(bounded.length, LOCAL_WISH_LIMIT);
  assert.equal(bounded[0].id, "local-bulk-7");
  assert.equal(bounded.at(-1).id, `local-bulk-${LOCAL_WISH_LIMIT + 6}`);
});

test("normalisation accepts seeds but drops nonsense and unsafe links", () => {
  const list = normalizeWishList(
    [
      { id: "seed-01", wish: "示例", color: "gold", seed: true, url: null },
      { id: "bad", wish: "", color: "gold" },
      { id: "unsafe", wish: "坏链接", url: "javascript:alert(1)", avatar: "data:text/html,x" },
      null,
    ],
    { seed: true },
  );
  assert.equal(list.length, 2);
  assert.equal(list[0].seed, true);
  assert.equal(list[1].seed, true);
  assert.equal(list[1].url, null);
  assert.equal(list[1].avatar, null);
});

test("GitHub Pages project addresses can identify their own repository", () => {
  assert.equal(
    inferGitHubRepo({ hostname: "alice.github.io", pathname: "/wishwell/" }),
    "alice/wishwell",
  );
  assert.equal(
    inferGitHubRepo({ hostname: "alice.github.io", pathname: "/wishwell/index.html" }),
    "alice/wishwell",
  );
  assert.equal(inferGitHubRepo({ hostname: "alice.github.io", pathname: "/" }), "alice/alice.github.io");
  assert.equal(inferGitHubRepo({ hostname: "localhost", pathname: "/" }), "");
  assert.equal(inferGitHubRepo({ hostname: "starry.example", pathname: "/" }), "");
});

test("local holidays wear their seasonal scenes, with explicit preview and off switches", () => {
  assert.equal(resolveSeason(new Date(2026, 11, 24, 0, 0, 0), ""), "christmas");
  assert.equal(resolveSeason(new Date(2026, 11, 25, 23, 59, 59), ""), "christmas");
  assert.equal(resolveSeason(new Date(2026, 11, 23, 23, 59, 59), ""), "");
  assert.equal(resolveSeason(new Date(2026, 11, 26, 0, 0, 0), ""), "");
  assert.equal(resolveSeason(new Date(2027, 0, 1, 0, 0, 0), ""), "newyear");
  assert.equal(resolveSeason(new Date(2027, 0, 1, 23, 59, 59), ""), "newyear");
  assert.equal(resolveSeason(new Date(2026, 11, 31, 23, 59, 59), ""), "");
  assert.equal(resolveSeason(new Date(2027, 0, 2, 0, 0, 0), ""), "");
  assert.equal(resolveSeason(new Date(2027, 5, 1), "?season=newyear"), "newyear");
  assert.equal(resolveSeason(new Date(2027, 5, 1), "?season=christmas"), "christmas");
  assert.equal(resolveSeason(new Date(2026, 11, 24), "?season=newyear"), "newyear");
  assert.equal(resolveSeason(new Date(2027, 0, 1), "?season=off"), "");
  assert.equal(resolveSeason(new Date(2026, 11, 25), "?season=off"), "");
  assert.equal(resolveSeason(new Date(2027, 0, 1), "?season=classic"), "");
  assert.equal(resolveSeason(new Date("not a date"), ""), "");
});

test("exported text limits are sensible and numeric", () => {
  assert.equal(NOTE_TEXT_LIMIT, 120);
  assert.ok(Array.isArray(COLOR_KEYS) && COLOR_KEYS.length >= 4);
});

test("a star's share link round-trips through the URL fragment", () => {
  assert.equal(starLinkHash("issue-12"), "#star=issue-12");
  assert.equal(starLinkHash("seed-05"), "#star=seed-05");
  assert.equal(starLinkHash("local-my0c8m7y-217b3d6aff"), "#star=local-my0c8m7y-217b3d6aff");
  assert.equal(starIdFromHash("#star=issue-12"), "issue-12");
  assert.equal(starIdFromHash("star=seed-05&from=friend"), "seed-05");
  assert.equal(starIdFromHash(starLinkHash("issue-12")), "issue-12");
  assert.equal(starIdFromHash("#hero-title"), null);
  assert.equal(starIdFromHash("#star=%3Cscript%3E"), null);
  assert.equal(starIdFromHash(""), null);
  assert.equal(starIdFromHash(null), null);
  assert.equal(starLinkHash("not a valid id"), "");
  assert.equal(starLinkHash("<script>"), "");
});

test("the atlas can search text, notes and authors, and filter by state", () => {
  const wishes = [
    { id: "a", wish: "愿外婆家的桂花树开花", note: "九月的风", author: "moon", state: "open", seed: false, local: false },
    { id: "b", wish: "A quiet morning in English", note: "", author: "Alice", state: "closed", seed: false, local: false },
    { id: "c", wish: "愿所有等待的人都有好消息", note: "", author: "lin", state: "closed", seed: true, local: false },
    { id: "d", wish: "本地试投的星", note: "", author: "今夜的你", state: "open", seed: false, local: true },
  ];
  assert.deepEqual(filterWishes(wishes, { query: "桂花" }).map((wish) => wish.id), ["a"]);
  assert.deepEqual(filterWishes(wishes, { query: "九月" }).map((wish) => wish.id), ["a"]);
  assert.deepEqual(filterWishes(wishes, { query: "alice" }).map((wish) => wish.id), ["b"]);
  assert.deepEqual(filterWishes(wishes, { query: "@alice" }).map((wish) => wish.id), ["b"]);
  assert.deepEqual(filterWishes(wishes, { query: "开井" }).map((wish) => wish.id), ["c"]);
  assert.deepEqual(filterWishes(wishes, { query: "愿", filter: "closed" }).map((wish) => wish.id), ["c"]);
  assert.deepEqual(filterWishes(wishes, { filter: "open" }).map((wish) => wish.id), ["a", "d"]);
  assert.deepEqual(filterWishes(wishes, { filter: "closed" }).map((wish) => wish.id), ["b", "c"]);
  assert.deepEqual(filterWishes(wishes, { query: "外婆 九月" }).map((wish) => wish.id), ["a"]);
  assert.deepEqual(filterWishes(wishes, { query: "九月 桂花" }).map((wish) => wish.id), ["a"]);
  assert.deepEqual(filterWishes(wishes, { query: "不存在" }), []);
  assert.equal(filterWishes(wishes, { filter: "something-else" }).length, 4);
  assert.equal(filterWishes(wishes, { query: "   " }).length, 4);
  assert.deepEqual(filterWishes(null), []);
});

test("a no-login wish can travel inside a safe #wish= link", () => {
  const original = {
    wish: "愿今晚的月亮替我抱抱你。",
    note: "不用回复，看到就好。\n🌙",
    color: "rose",
  };
  const token = encodeGuestWish(original);
  assert.match(token, /^[A-Za-z0-9_-]+$/);
  const decoded = decodeGuestWish(token);
  assert.equal(decoded.wish, original.wish);
  assert.equal(decoded.note, original.note);
  assert.equal(decoded.color, "rose");
  assert.equal(decoded.guest, true);
  assert.equal(decoded.local, false);
  assert.equal(decoded.author, "远方的旅人");
  assert.match(decoded.id, /^guest-[a-z0-9]+$/);
  const hostile = decodeGuestWish(
    encodeGuestWish({ wish: "<img src=x onerror=alert(1)>", note: "<script>alert(1)</script>" }),
  );
  assert.equal(hostile.wish, "<img src=x onerror=alert(1)>");
  assert.equal(hostile.note, "<script>alert(1)</script>");
  assert.equal(hostile.url, null);
  assert.equal(hostile.avatar, null);
  assert.equal(hostile.author, "远方的旅人");
  assert.equal(guestWishFromHash(guestWishHash(original)).wish, original.wish);
  assert.deepEqual(filterWishes([decoded], { query: "寄来的" }).map((wish) => wish.id), [decoded.id]);
  assert.deepEqual(filterWishes([decoded], { query: "月亮" }).map((wish) => wish.id), [decoded.id]);

  const long = decodeGuestWish(encodeGuestWish({ wish: "愿".repeat(80), note: "好".repeat(180), color: "not-a-color" }));
  assert.equal(textLength(long.wish), 60);
  assert.equal(textLength(long.note), 120);
  assert.equal(long.color, fallbackColor(`guest:${long.wish}`));

  assert.equal(decodeGuestWish("not a token!"), null);
  assert.equal(decodeGuestWish("abcd"), null);
  assert.equal(decodeGuestWish(Buffer.from(JSON.stringify({ v: 1, w: "", n: "", c: "gold" })).toString("base64url")), null);
  assert.equal(decodeGuestWish(Buffer.from(JSON.stringify({ v: 2, w: "你好", n: "", c: "gold" })).toString("base64url")), null);
  assert.equal(decodeGuestWish(Buffer.from("not json").toString("base64url")), null);
  assert.equal(guestWishFromHash("#star=seed-01"), null);
  assert.equal(encodeGuestWish({ wish: "   " }), "");
});

test("older wishes become meteors once the fixed sky is full", () => {
  const seeds = Array.from({ length: 12 }, (_, index) => ({
    id: `seed-${String(index + 1).padStart(2, "0")}`,
    seed: true,
    createdAt: "2025-01-01T00:00:00.000Z",
  }));
  const others = Array.from(
    { length: SKY_STAR_LIMIT - seeds.length + 9 },
    (_, index) => ({
      id: `issue-${index + 1}`,
      createdAt: new Date(Date.UTC(2026, 0, 1, 0, 0, index)).toISOString(),
    }),
  );
  const sky = splitSkyStars([...seeds, ...others]);
  assert.equal(SKY_STAR_LIMIT, 60);
  assert.equal(sky.lit.length, SKY_STAR_LIMIT);
  assert.equal(sky.meteors.length, 9);
  assert.equal(sky.lit.filter((wish) => wish.seed).length, 12);
  assert.deepEqual(
    sky.meteors.map((wish) => wish.id),
    others.slice(0, 9).map((wish) => wish.id),
  );
  assert.equal(sky.lit.some((wish) => wish.id === others.at(-1).id), true);

  const exactlyFull = splitSkyStars([...seeds, ...others.slice(0, SKY_STAR_LIMIT - seeds.length)]);
  assert.equal(exactlyFull.lit.length, SKY_STAR_LIMIT);
  assert.equal(exactlyFull.meteors.length, 0);

  const tiny = splitSkyStars([...seeds, ...others], 5);
  assert.equal(tiny.lit.length, 12);
  assert.equal(tiny.lit.every((wish) => wish.seed), true);
  assert.equal(tiny.meteors.length, others.length);
  assert.deepEqual(splitSkyStars(null), { lit: [], meteors: [] });
});
