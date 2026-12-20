#!/usr/bin/env node
/**
 * 从 git 提交历史生成 changelog.json
 *
 * 用法：
 *   node scripts/gen-changelog.mjs            # 默认取最近 200 条
 *   node scripts/gen-changelog.mjs --limit 500
 *
 * 约定：
 *   - 只认约定式提交：feat / fix / perf / docs / refactor / chore
 *     例：feat: 新增趣加邮件工具
 *         fix(logistics): 修复空表导出报错
 *         feat(aging)!: 重构拆分逻辑       ← 带 ! 仍归为 feat，但会标注
 *   - 非约定式提交（如 "update"、"Merge branch..."）会被归为 chore，
 *     合并提交、空提交会被过滤掉
 *   - 同一个 commit 里 subject 后面如果跟了 body，只取 subject
 */

import { execSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";

const LIMIT_DEFAULT = 200;
const TYPES = new Set(["feat", "fix", "perf", "docs", "refactor", "chore"]);
const OUT_FILE = resolve(process.cwd(), "changelog.json");

function arg(name, def) {
  const i = process.argv.indexOf(name);
  return i !== -1 && process.argv[i + 1] ? process.argv[i + 1] : def;
}

const limit =
  parseInt(arg("--limit", String(LIMIT_DEFAULT)), 10) || LIMIT_DEFAULT;

function gitLog(limit) {
  try {
    // %x1f = ASCII Unit Separator，比 "|" 更安全（subject 里可能含 |）
    const cmd = `git log -n ${limit} --pretty=format:"%ad%x1f%s" --date=short`;
    return execSync(cmd, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch (err) {
    if (/not a git repository/i.test(String(err))) {
      console.error("✗ 当前目录不是 git 仓库，无法生成 changelog.json");
    } else if (/does not have any commits/i.test(String(err))) {
      console.error("✗ 当前仓库还没有任何提交记录");
    } else {
      console.error("✗ git log 执行失败：", err.message);
    }
    process.exit(1);
  }
}

function parseSubject(subject) {
  const s = subject.trim();

  // 过滤掉合并提交、回滚提交
  if (/^(Merge |Revert |Initial commit)/i.test(s)) return null;

  // 约定式：type(scope)?!?: text
  const m = s.match(
    /^(feat|fix|perf|docs|refactor|chore)(?:\([^)]*\))?(!)?\s*:\s*(.+)$/i,
  );
  if (m) {
    const type = m[1].toLowerCase();
    const text = m[3].trim();
    return { type, text };
  }

  // 非约定式：归为 chore，文本保留原文
  return { type: "chore", text: s };
}

function main() {
  const raw = gitLog(limit);
  if (!raw.trim()) {
    console.error("✗ 没有可用的提交记录");
    process.exit(1);
  }

  const map = new Map(); // date -> { date, items: [] }

  for (const line of raw.split("\n")) {
    if (!line.trim()) continue;
    const [date, ...rest] = line.split("\x1f");
    const subject = rest.join("\x1f");
    if (!date || !subject) continue;

    const parsed = parseSubject(subject);
    if (!parsed) continue;

    if (!map.has(date)) map.set(date, { date, items: [] });
    map.get(date).items.push(parsed);
  }

  const list = [...map.values()].sort((a, b) => b.date.localeCompare(a.date));

  writeFileSync(OUT_FILE, JSON.stringify(list, null, 2) + "\n", "utf8");

  const totalItems = list.reduce((n, g) => n + g.items.length, 0);
  console.log(`✓ 已生成 ${OUT_FILE}`);
  console.log(
    `  日期分组：${list.length} 天，条目：${totalItems} 条，来源：最近 ${limit} 个提交`,
  );
}

main();
