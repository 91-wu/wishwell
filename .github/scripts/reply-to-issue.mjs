#!/usr/bin/env node
/**
 * After a wish has been gathered and deployed, leave one gentle reply in the
 * issue that began it. A hidden marker makes the greeting idempotent.
 */

import path from "node:path";
import { pathToFileURL } from "node:url";

import { isMutedWish, loadModeration } from "./build-wishes.mjs";
import { toWish } from "../../site/lib/wishes.js";

const GREETING_MARKER = "<!-- wishwell:star-lit -->";
const LOGIN_PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;

function apiHeaders(token) {
  return {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${token}`,
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "wishwell-keeper",
  };
}

/** Do not promise a star to a wish that moderation kept out of the sky. */
export function shouldGreetWish(issue, repository, moderation = {}) {
  const wish = toWish(issue, repository);
  if (!wish) return false;
  return !isMutedWish(issue, wish, moderation);
}

export function buildGreeting({ login = "", siteUrl = "" } = {}) {
  const mention = LOGIN_PATTERN.test(login) ? `@${login} ` : "";
  let safeSite = "";
  try {
    const url = new URL(siteUrl);
    if (url.protocol === "https:") safeSite = url.href;
  } catch {
    safeSite = "";
  }
  const line = safeSite
    ? `它已经被收进[星愿井的夜空](${safeSite})，正在亮起来。`
    : "它已经被收进星愿井的夜空，正在亮起来。";
  return [
    "## ✦ 你的星，升起来了",
    "",
    `${mention}谢谢你投下的这颗心愿。${line}`,
    "",
    "愿它亮得比预想中更久一些。",
    "",
    GREETING_MARKER,
    "",
  ].join("\n");
}

export async function replyToIssue({
  repository,
  token,
  issueNumber,
  author = "",
  siteUrl = "",
  apiUrl = "https://api.github.com",
  fetchImpl = globalThis.fetch,
} = {}) {
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository ?? "")) {
    throw new Error("GITHUB_REPOSITORY must look like owner/name.");
  }
  const number = Number(issueNumber);
  if (!Number.isInteger(number) || number <= 0) {
    return { commented: false, reason: "not-an-issue" };
  }
  if (!token) throw new Error("A GITHUB_TOKEN is required to leave a reply.");

  const root = String(apiUrl).replace(/\/+$/, "");
  const endpoint = `${root}/repos/${repository}/issues/${number}/comments`;
  const headers = apiHeaders(token);

  // A reopened issue or a retried workflow should not gather a pile of copies.
  for (let page = 1; page <= 10; page += 1) {
    const response = await fetchImpl(`${endpoint}?per_page=100&page=${page}`, { headers });
    if (!response.ok) throw new Error(`GitHub API answered ${response.status} while reading replies.`);
    const batch = await response.json();
    if (!Array.isArray(batch)) throw new Error("GitHub API returned an unexpected comments payload.");
    if (batch.some((comment) => String(comment?.body ?? "").includes(GREETING_MARKER))) {
      return { commented: false, reason: "already-greeted" };
    }
    if (batch.length < 100) break;
  }

  const posted = await fetchImpl(endpoint, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({ body: buildGreeting({ login: author, siteUrl }) }),
  });
  if (!posted.ok) {
    const detail = await posted.text().catch(() => "");
    throw new Error(`GitHub API answered ${posted.status} while greeting the issue: ${detail.slice(0, 240)}`);
  }
  return { commented: true };
}

async function main() {
  const repository = process.env.GITHUB_REPOSITORY ?? "";
  const token = process.env.GITHUB_TOKEN ?? "";
  const apiUrl = process.env.GITHUB_API_URL || "https://api.github.com";
  const issueNumber = Number(process.env.ISSUE_NUMBER);
  if (!repository || !token) throw new Error("GITHUB_REPOSITORY and GITHUB_TOKEN are required.");
  if (!Number.isInteger(issueNumber) || issueNumber <= 0) {
    process.stdout.write("[wishwell] reply skipped: no issue number.\n");
    return;
  }

  const issueResponse = await fetch(
    `${apiUrl.replace(/\/+$/, "")}/repos/${repository}/issues/${issueNumber}`,
    { headers: apiHeaders(token) },
  );
  if (!issueResponse.ok) {
    throw new Error(`GitHub API answered ${issueResponse.status} while checking the wish.`);
  }
  const issue = await issueResponse.json();
  const moderation = await loadModeration(process.cwd());
  if (!shouldGreetWish(issue, repository, moderation)) {
    process.stdout.write("[wishwell] reply skipped: the wish was filtered or left empty.\n");
    return;
  }

  const result = await replyToIssue({
    repository,
    token,
    issueNumber,
    author: issue.user?.login ?? process.env.ISSUE_AUTHOR ?? "",
    siteUrl: process.env.SITE_URL ?? "",
    apiUrl,
  });
  process.stdout.write(`[wishwell] reply: ${JSON.stringify(result)}\n`);
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : "";
if (invokedPath && import.meta.url === pathToFileURL(invokedPath).href) {
  main().catch((error) => {
    console.error(`[wishwell] Could not leave the reply: ${error.message}`);
    process.exitCode = 1;
  });
}
