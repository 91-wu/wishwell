import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import vm from "node:vm";

import {
  buildWishData,
  fetchIssues,
  isSameSky,
  normalizeModeration,
  renderWishFiles,
  run,
} from "../.github/scripts/build-wishes.mjs";
import { buildGreeting, replyToIssue, shouldGreetWish } from "../.github/scripts/reply-to-issue.mjs";

const REPO = "alice/wishwell";

function makeIssue(number, overrides = {}) {
  return {
    number,
    title: `愿第 ${number} 个愿望有回声。`,
    body: `一句附言 ${number}\n\n<!-- wishwell:color=tide -->`,
    state: "open",
    created_at: `2026-11-${String(((number - 1) % 28) + 1).padStart(2, "0")}T10:00:00Z`,
    updated_at: "2026-12-01T10:00:00Z",
    html_url: `https://github.com/${REPO}/issues/${number}`,
    user: { login: "alice", avatar_url: "https://avatars.githubusercontent.com/u/1?v=4" },
    ...overrides,
  };
}

function jsonResponse(body, { ok = true, status = 200 } = {}) {
  return {
    ok,
    status,
    json: async () => body,
    text: async () => (typeof body === "string" ? body : JSON.stringify(body)),
  };
}

test("issue payloads become an ordered, filtered sky", () => {
  const issues = [
    makeIssue(3, { created_at: "2026-12-03T00:00:00Z" }),
    makeIssue(1, { created_at: "2026-12-01T00:00:00Z" }),
    makeIssue(2, { title: "许愿：" }),
    makeIssue(99, { pull_request: { url: "https://api.github.com/repos/x/y/pulls/99" } }),
    makeIssue(4, { title: "【许愿】愿第四个愿望也被听见。", state: "closed", created_at: "2026-12-04T00:00:00Z" }),
  ];
  const moment = new Date("2026-12-23T15:00:00Z");
  const data = buildWishData(issues, REPO, moment);
  assert.equal(data.version, 1);
  assert.equal(data.repo, REPO);
  assert.equal(data.updatedAt, moment.toISOString());
  assert.deepEqual(data.wishes.map((wish) => wish.number), [1, 3, 4]);
  assert.equal(data.wishes[0].color, "tide");
  assert.equal(data.wishes[2].wish, "愿第四个愿望也被听见。");
  assert.equal(data.wishes[2].state, "closed");
  assert.deepEqual(data.wishes[0].url, `https://github.com/${REPO}/issues/1`);
  assert.equal(data.wishes.every((wish) => wish.seed === false), true);
});

test("the rendered JSON and script files carry the same data", () => {
  const data = buildWishData([makeIssue(1)], REPO, new Date("2026-12-23T00:00:00Z"));
  const files = renderWishFiles(data);
  assert.deepEqual(JSON.parse(files.json), data);
  const context = { window: {} };
  vm.runInNewContext(files.js, context);
  assert.deepEqual(JSON.parse(JSON.stringify(context.window.WISHWELL_DATA)), data);
  assert.equal(files.js.startsWith("window.WISHWELL_DATA = "), true);
});

test("identical skies are noticed even when their clocks differ", () => {
  const early = buildWishData([makeIssue(1)], REPO, new Date("2026-12-01T00:00:00Z"));
  const late = buildWishData([makeIssue(1)], REPO, new Date("2026-12-30T00:00:00Z"));
  assert.equal(isSameSky(early, late), true);
  const shifted = buildWishData([makeIssue(1), makeIssue(2)], REPO, new Date("2026-12-30T00:00:00Z"));
  assert.equal(isSameSky(early, shifted), false);
  assert.equal(isSameSky(null, late), false);
  assert.equal(isSameSky({ ...early, repo: "other/repo" }, late), false);
});

test("moderation filters labelled or foul-mouthed issues before they reach the sky", () => {
  const moderation = normalizeModeration({
    hiddenLabels: ["wishwell:hidden"],
    blockedPhrases: ["坏话", "DoNotSay"],
  });
  assert.deepEqual(moderation, {
    hiddenLabels: ["wishwell:hidden"],
    blockedPhrases: ["坏话", "donotsay"],
  });
  const issues = [
    makeIssue(1, { title: "愿一切顺利。" }),
    makeIssue(2, { title: "这是一句坏话，不该亮起来。" }),
    makeIssue(3, { title: "正常标题", body: "附言里有 doNotSay 这样的词" }),
    makeIssue(4, { title: "另一个正常愿望", labels: [{ name: "Wishwell:Hidden" }] }),
    makeIssue(5, { title: "这也正常", labels: ["wishwell:hidden"] }),
    makeIssue(6, { title: "注释里的词不算", body: "<!-- 坏话 -->正常的附言" }),
  ];
  const data = buildWishData(issues, REPO, new Date("2026-12-23T15:00:00Z"), moderation);
  assert.deepEqual(data.wishes.map((wish) => wish.number), [1, 6]);
});

test("run reads moderation.json, removes filtered stars, and brings them back after a fix", async () => {
  const cwd = await mkdtemp(path.join(os.tmpdir(), "wishwell-moderation-"));
  try {
    await mkdir(path.join(cwd, "site", "data"), { recursive: true });
    await writeFile(
      path.join(cwd, "moderation.json"),
      JSON.stringify({ hiddenLabels: ["wishwell:hidden"], blockedPhrases: ["坏话"] }),
      "utf8",
    );
    let issues = [makeIssue(1), makeIssue(2, { title: "一句坏话" })];
    const fakeFetch = async (url) => {
      const page = Number(new URL(url).searchParams.get("page"));
      return jsonResponse(page === 1 ? issues : []);
    };
    const logs = [];
    const log = (message) => logs.push(message);
    const jsonPath = path.join(cwd, "site", "data", "wishes.json");
    const first = await run({
      repository: REPO, token: "t", cwd, fetchImpl: fakeFetch, log, now: new Date("2026-12-23T15:00:00Z"),
    });
    assert.equal(first.changed, true);
    assert.equal(first.mutedCount, 1);
    assert.deepEqual(JSON.parse(await readFile(jsonPath, "utf8")).wishes.map((wish) => wish.number), [1]);
    assert.ok(logs.some((line) => line.includes("set aside 1 wish")));

    issues = [makeIssue(1, { labels: [{ name: "wishwell:hidden" }] }), makeIssue(2, { title: "一句坏话" })];
    const second = await run({
      repository: REPO, token: "t", cwd, fetchImpl: fakeFetch, log, now: new Date("2026-12-24T15:00:00Z"),
    });
    assert.equal(second.changed, true);
    assert.equal(second.mutedCount, 2);
    assert.deepEqual(JSON.parse(await readFile(jsonPath, "utf8")).wishes, []);

    issues = [makeIssue(1), makeIssue(2, { title: "改好以后，这句话可以亮起来。" })];
    const third = await run({
      repository: REPO, token: "t", cwd, fetchImpl: fakeFetch, log, now: new Date("2026-12-25T15:00:00Z"),
    });
    assert.equal(third.changed, true);
    assert.equal(third.mutedCount, 0);
    assert.deepEqual(JSON.parse(await readFile(jsonPath, "utf8")).wishes.map((wish) => wish.number), [1, 2]);
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
});

test("a muted or empty wish never gets told that its star rose", () => {
  const moderation = { hiddenLabels: ["wishwell:hidden"], blockedPhrases: ["坏话"] };
  assert.equal(shouldGreetWish(makeIssue(1), REPO, moderation), true);
  assert.equal(shouldGreetWish(makeIssue(2, { title: "一句坏话" }), REPO, moderation), false);
  assert.equal(shouldGreetWish(makeIssue(3, { labels: [{ name: "wishwell:hidden" }] }), REPO, moderation), false);
  assert.equal(shouldGreetWish(makeIssue(4, { title: "许愿：" }), REPO, moderation), false);
  assert.equal(shouldGreetWish(makeIssue(5, { pull_request: {} }), REPO, moderation), false);
});

test("fetching issues follows pages, sends the right headers, and drops pull requests", async () => {
  const pageOne = Array.from({ length: 100 }, (_, index) =>
    index === 99 ? makeIssue(100, { pull_request: {} }) : makeIssue(index + 1),
  );
  const pageTwo = [makeIssue(101)];
  const calls = [];
  const fakeFetch = async (url, options) => {
    const parsed = new URL(url);
    calls.push({ parsed, options });
    const page = Number(parsed.searchParams.get("page"));
    return jsonResponse(page === 1 ? pageOne : page === 2 ? pageTwo : []);
  };
  const issues = await fetchIssues({
    repository: REPO,
    token: "not-a-real-token",
    apiUrl: "https://api.github.example/",
    fetchImpl: fakeFetch,
  });
  assert.equal(issues.length, 100);
  assert.equal(issues.some((issue) => issue.number === 100), false);
  assert.equal(issues.at(-1).number, 101);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].parsed.pathname, "/repos/alice/wishwell/issues");
  assert.equal(calls[0].parsed.searchParams.get("state"), "all");
  assert.equal(calls[0].parsed.searchParams.get("per_page"), "100");
  assert.equal(calls[0].parsed.searchParams.get("sort"), "created");
  assert.equal(calls[0].parsed.searchParams.get("direction"), "asc");
  assert.equal(calls[1].parsed.searchParams.get("page"), "2");
  assert.equal(calls[0].options.headers.Authorization, "Bearer not-a-real-token");
  assert.equal(calls[0].options.headers.Accept, "application/vnd.github+json");
});

test("a GitHub API failure is loud and clear", async () => {
  const fakeFetch = async () => jsonResponse("the well is closed", { ok: false, status: 503 });
  await assert.rejects(
    fetchIssues({ repository: REPO, token: "t", fetchImpl: fakeFetch }),
    /GitHub API answered 503/,
  );
  await assert.rejects(fetchIssues({ repository: "nope", token: "t" }), /owner\/name/);
});

test("run writes both files only when something has changed", async () => {
  const cwd = await mkdtemp(path.join(os.tmpdir(), "wishwell-test-"));
  try {
    await mkdir(path.join(cwd, "site", "data"), { recursive: true });
    let issues = [makeIssue(1)];
    const fakeFetch = async (url) => {
      const parsed = new URL(url);
      return jsonResponse(Number(parsed.searchParams.get("page")) === 1 ? issues : []);
    };
    const log = () => {};
    const first = await run({
      repository: REPO,
      token: "t",
      cwd,
      fetchImpl: fakeFetch,
      log,
      now: new Date("2026-12-23T00:00:00Z"),
    });
    assert.equal(first.changed, true);
    const jsonPath = path.join(cwd, "site", "data", "wishes.json");
    const jsPath = path.join(cwd, "site", "data", "wishes.js");
    const firstJson = await readFile(jsonPath, "utf8");
    const firstJs = await readFile(jsPath, "utf8");
    assert.equal(JSON.parse(firstJson).updatedAt, "2026-12-23T00:00:00.000Z");
    assert.equal(JSON.parse(firstJson).wishes.length, 1);
    assert.equal(firstJs, renderWishFiles(JSON.parse(firstJson)).js);

    const second = await run({
      repository: REPO,
      token: "t",
      cwd,
      fetchImpl: fakeFetch,
      log,
      now: new Date("2026-12-24T00:00:00Z"),
    });
    assert.equal(second.changed, false);
    assert.equal(await readFile(jsonPath, "utf8"), firstJson);
    assert.equal(await readFile(jsPath, "utf8"), firstJs);

    issues = [makeIssue(1, { state: "closed" }), makeIssue(2)];
    const third = await run({
      repository: REPO,
      token: "t",
      cwd,
      fetchImpl: fakeFetch,
      log,
      now: new Date("2026-12-25T00:00:00Z"),
    });
    assert.equal(third.changed, true);
    const thirdData = JSON.parse(await readFile(jsonPath, "utf8"));
    assert.equal(thirdData.wishes.length, 2);
    assert.equal(thirdData.wishes[0].state, "closed");
    assert.equal(thirdData.updatedAt, "2026-12-25T00:00:00.000Z");
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
});

test("the greeting is gentle, safe to embed, and never repeated", async () => {
  const greeting = buildGreeting({ login: "alice", siteUrl: "https://alice.github.io/wishwell/" });
  assert.match(greeting, /^## ✦ 你的星，升起来了/);
  assert.match(greeting, /@alice/);
  assert.match(greeting, /\[星愿井的夜空\]\(https:\/\/alice\.github\.io\/wishwell\/\)/);
  assert.match(greeting, /wishwell:star-lit/);
  const unsafe = buildGreeting({ login: "<script>", siteUrl: "javascript:alert(1)" });
  assert.doesNotMatch(unsafe, /@<script>/);
  assert.doesNotMatch(unsafe, /javascript:/);

  let postedBody = null;
  let posted = false;
  const successFetch = async (url, options = {}) => {
    if (options.method === "POST") {
      posted = true;
      postedBody = JSON.parse(options.body).body;
      return jsonResponse({ id: 1 }, { status: 201 });
    }
    return jsonResponse([]);
  };
  const created = await replyToIssue({
    repository: REPO,
    token: "t",
    issueNumber: 7,
    author: "alice",
    siteUrl: "https://alice.github.io/wishwell/",
    fetchImpl: successFetch,
  });
  assert.deepEqual(created, { commented: true });
  assert.equal(posted, true);
  assert.match(postedBody, /@alice/);

  const alreadyFetch = async (url, options = {}) => {
    if (options.method === "POST") throw new Error("should not post twice");
    return jsonResponse([{ body: "hello\n<!-- wishwell:star-lit -->" }]);
  };
  const repeated = await replyToIssue({
    repository: REPO,
    token: "t",
    issueNumber: 7,
    fetchImpl: alreadyFetch,
  });
  assert.deepEqual(repeated, { commented: false, reason: "already-greeted" });
  assert.deepEqual(
    await replyToIssue({ repository: REPO, token: "t", issueNumber: undefined }),
    { commented: false, reason: "not-an-issue" },
  );
});

test("committed wish data and its script twin agree", async () => {
  const json = JSON.parse(await readFile(new URL("../site/data/wishes.json", import.meta.url), "utf8"));
  const code = await readFile(new URL("../site/data/wishes.js", import.meta.url), "utf8");
  const context = { window: {} };
  vm.runInNewContext(code, context);
  assert.deepEqual(JSON.parse(JSON.stringify(context.window.WISHWELL_DATA)), json);
  assert.equal(json.version, 1);
  assert.ok(Array.isArray(json.wishes));
});
