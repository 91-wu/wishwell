#!/usr/bin/env node
/**
 * The keeper of the well.
 *
 * Reads every issue (open and closed) from the GitHub API, turns wishes into
 * the tiny data file the star map uses, and writes it only when the sky has
 * actually changed. GitHub Actions commits the result.
 */

import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { isWishIssue, toWish } from "../../site/lib/wishes.js";

export const WISHES_JSON_PATH = "site/data/wishes.json";
export const WISHES_JS_PATH = "site/data/wishes.js";
export const MODERATION_PATH = "moderation.json";
export const DEFAULT_HIDDEN_LABELS = Object.freeze(["wishwell:hidden"]);

/** Read the two moderation tools: hidden labels and blocked phrases. */
export function normalizeModeration(raw = {}) {
  const source = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const labels = Array.isArray(source.hiddenLabels) ? source.hiddenLabels : DEFAULT_HIDDEN_LABELS;
  const phrases = Array.isArray(source.blockedPhrases) ? source.blockedPhrases : [];
  const tidy = (list) =>
    [...new Set(
      list
        .filter((value) => typeof value === "string")
        .map((value) => value.trim().toLocaleLowerCase())
        .filter(Boolean),
    )];
  return { hiddenLabels: tidy(labels), blockedPhrases: tidy(phrases) };
}

export async function loadModeration(cwd = process.cwd()) {
  let raw;
  try {
    raw = JSON.parse(await readFile(path.join(cwd, MODERATION_PATH), "utf8"));
  } catch (error) {
    if (error?.code === "ENOENT") return normalizeModeration({});
    throw new Error(`moderation.json could not be read: ${error.message}`);
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("moderation.json must contain a JSON object.");
  }
  return normalizeModeration(raw);
}

/**
 * A wish is kept out of the sky when its Issue wears a hidden label or when
 * its visible title/note contains a configured phrase. Labels are the
 * reversible manual switch; phrases are the mild automatic safety net.
 */
export function isMutedWish(issue, wish, moderation = {}) {
  const settings = normalizeModeration(moderation);
  const labels = (Array.isArray(issue?.labels) ? issue.labels : [])
    .map((label) => (typeof label === "string" ? label : label?.name ?? ""))
    .map((label) => label.trim().toLocaleLowerCase())
    .filter(Boolean);
  if (settings.hiddenLabels.some((label) => labels.includes(label))) return true;

  const haystack = `${wish?.wish ?? ""}\n${wish?.note ?? ""}`.toLocaleLowerCase();
  return settings.blockedPhrases.some((phrase) => haystack.includes(phrase));
}

/**
 * Fetch all issues, including closed ones, following the REST API's pages.
 * Pull requests are filtered out later: the issues endpoint also returns them.
 */
export async function fetchIssues({
  repository,
  token,
  apiUrl = "https://api.github.com",
  fetchImpl = globalThis.fetch,
}) {
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository ?? "")) {
    throw new Error("GITHUB_REPOSITORY must look like owner/name.");
  }
  if (!token) throw new Error("A GITHUB_TOKEN is required to read issues.");
  if (typeof fetchImpl !== "function") throw new Error("fetch is not available in this Node runtime.");

  const [owner, name] = repository.split("/");
  const root = String(apiUrl).replace(/\/+$/, "");
  const perPage = 100;
  const issues = [];

  for (let page = 1; page <= 100; page += 1) {
    const endpoint = new URL(`${root}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/issues`);
    endpoint.searchParams.set("state", "all");
    endpoint.searchParams.set("per_page", String(perPage));
    endpoint.searchParams.set("page", String(page));
    endpoint.searchParams.set("sort", "created");
    endpoint.searchParams.set("direction", "asc");

    const response = await fetchImpl(endpoint.href, {
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${token}`,
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "wishwell-keeper",
      },
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new Error(
        `GitHub API answered ${response.status} on page ${page}: ${detail.slice(0, 240)}`,
      );
    }
    const batch = await response.json();
    if (!Array.isArray(batch)) throw new Error("GitHub API returned an unexpected issues payload.");
    issues.push(...batch);
    if (batch.length < perPage) break;
    if (page === 100) throw new Error("Too many pages of wishes; stopping at 10,000 issues.");
  }

  return issues.filter((issue) => isWishIssue(issue));
}

/** Turn the API payload into the stable, ordered shape consumed by the site. */
export function buildWishData(issues, repository, now = new Date(), moderation = {}) {
  const settings = normalizeModeration(moderation);
  const wishes = (Array.isArray(issues) ? issues : [])
    .map((issue) => {
      const wish = toWish(issue, repository);
      if (!wish) return null;
      return isMutedWish(issue, wish, settings) ? null : wish;
    })
    .filter(Boolean)
    .sort((left, right) => {
      const byTime = left.createdAt.localeCompare(right.createdAt);
      return byTime !== 0 ? byTime : (left.number ?? 0) - (right.number ?? 0);
    });

  return {
    version: 1,
    repo: repository,
    updatedAt: now.toISOString(),
    wishes,
  };
}

export function renderWishFiles(data) {
  return {
    json: `${JSON.stringify(data, null, 2)}\n`,
    js: `window.WISHWELL_DATA = ${JSON.stringify(data)};\n`,
  };
}

/** Whether an existing data file already says exactly the same thing. */
export function isSameSky(existing, next) {
  if (!existing || typeof existing !== "object") return false;
  if (existing.version !== 1 || existing.repo !== next.repo) return false;
  if (!Array.isArray(existing.wishes)) return false;
  return JSON.stringify(existing.wishes) === JSON.stringify(next.wishes);
}

export async function run({
  repository,
  token,
  apiUrl = "https://api.github.com",
  cwd = process.cwd(),
  now = new Date(),
  fetchImpl = globalThis.fetch,
  log = console.log,
} = {}) {
  const moderation = await loadModeration(cwd);
  const issues = await fetchIssues({ repository, token, apiUrl, fetchImpl });
  const next = buildWishData(issues, repository, now, moderation);
  const unmuted = buildWishData(issues, repository, now, { hiddenLabels: [], blockedPhrases: [] });
  const mutedCount = unmuted.wishes.length - next.wishes.length;
  if (mutedCount > 0) {
    log(`[wishwell] The keeper quietly set aside ${mutedCount} wish(es) by moderation.`);
  }
  const jsonPath = path.join(cwd, WISHES_JSON_PATH);
  const jsPath = path.join(cwd, WISHES_JS_PATH);
  let existing = null;
  try {
    existing = JSON.parse(await readFile(jsonPath, "utf8"));
  } catch {
    existing = null;
  }

  if (isSameSky(existing, next)) {
    log(`[wishwell] The sky is already up to date (${next.wishes.length} stars).`);
    return { changed: false, data: existing, mutedCount };
  }

  const files = renderWishFiles(next);
  await writeFile(jsonPath, files.json, "utf8");
  await writeFile(jsPath, files.js, "utf8");
  log(`[wishwell] Wrote ${next.wishes.length} star(s) into the night sky.`);
  return { changed: true, data: next, mutedCount };
}

async function main() {
  const repository = process.env.GITHUB_REPOSITORY ?? "";
  const token = process.env.GITHUB_TOKEN ?? "";
  const apiUrl = process.env.GITHUB_API_URL || "https://api.github.com";
  if (!repository || !token) {
    throw new Error("GITHUB_REPOSITORY and GITHUB_TOKEN are required.");
  }
  const result = await run({ repository, token, apiUrl });
  if (!result.changed) process.stdout.write("::notice title=Wishwell::夜空早已记录下这些心愿，无需新的提交。\n");
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : "";
if (invokedPath && import.meta.url === pathToFileURL(invokedPath).href) {
  main().catch((error) => {
    console.error(`[wishwell] ${error.message}`);
    process.exitCode = 1;
  });
}
