#!/usr/bin/env node
import { execSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";

const LIMIT_DEFAULT = 200;
const OUT_JSON = resolve(process.cwd(), "changelog.json");
const OUT_JS = resolve(process.cwd(), "changelog.js");

function arg(name, def) {
  const i = process.argv.indexOf(name);
  return i !== -1 && process.argv[i + 1] ? process.argv[i + 1] : def;
}
const limit =
  parseInt(arg("--limit", String(LIMIT_DEFAULT)), 10) || LIMIT_DEFAULT;

function gitLog(n) {
  try {
    const cmd = `git log -n ${n} --pretty=format:"%ad%x1f%s" --date=short`;
    return execSync(cmd, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch (err) {
    console.error("✗ git log 执行失败：", err.message);
    process.exit(1);
  }
}

function parseSubject(subject) {
  const s = subject.trim();

  // 过滤合并/回滚/初始化
  if (/^(Merge |Revert |Initial commit)/i.test(s)) return null;

  // 过滤生成更新记录自身产生的提交，防止自污染
  if (/^(chore(\(.+\))?!?\s*:\s*)?(更新.*记录|update.*changelog)/i.test(s))
    return null;

  // 约定式提交：type(scope)?!?: text
  const m = s.match(
    /^(feat|fix|perf|docs|refactor|chore)(?:\([^)]*\))?(!)?\s*:\s*(.+)$/i,
  );
  if (m) return { type: m[1].toLowerCase(), text: m[3].trim() };

  // 非约定式归为 chore
  return { type: "chore", text: s };
}

function main() {
  const raw = gitLog(limit);
  if (!raw.trim()) {
    console.error("✗ 没有可用的提交记录");
    process.exit(1);
  }

  const map = new Map();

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
  const jsonText = JSON.stringify(list, null, 2) + "\n";

  writeFileSync(OUT_JSON, jsonText, "utf8");
  writeFileSync(
    OUT_JS,
    "/* 自动生成，请勿手改。由 scripts/gen-changelog.mjs 输出 */\n" +
      "window.CHANGELOG_DATA = " +
      jsonText +
      ";\n",
    "utf8",
  );

  const totalItems = list.reduce((n, g) => n + g.items.length, 0);
  console.log(`✓ 已生成 changelog.json 和 changelog.js`);
  console.log(
    `  日期分组：${list.length} 天，条目：${totalItems} 条，来源：最近 ${limit} 个提交`,
  );
}

main();
