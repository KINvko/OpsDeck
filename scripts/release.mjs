#!/usr/bin/env node
/**
 * 用法：npm run release -- "feat: 新增某某功能"
 *
 * 做的事情：
 *   1. git add -A
 *   2. git commit -m "<msg>"
 *   3. 生成 changelog.json / changelog.js（此时已包含刚才的提交）
 *   4. git add changelog.json changelog.js
 *   5. git commit --amend --no-edit（把更新记录合并进刚才那次提交）
 */
import { execSync } from "node:child_process";

const msg = process.argv.slice(2).join(" ").trim();
if (!msg) {
  console.error(
    '✗ 请提供提交信息，例如：npm run release -- "feat: 新增某某功能"',
  );
  process.exit(1);
}

function run(cmd) {
  console.log("> " + cmd);
  execSync(cmd, { stdio: "inherit" });
}

try {
  run("git add -A");

  // 如果没有变更可提交，也允许只更新 changelog
  let hasStaged = true;
  try {
    execSync("git diff --cached --quiet", { stdio: "ignore" });
    hasStaged = false;
  } catch (e) {
    hasStaged = true;
  }

  if (hasStaged) {
    run(`git commit -m ${JSON.stringify(msg)}`);
  } else {
    console.log("ℹ 没有新的代码变更，跳过 commit");
  }

  run("node scripts/gen-changelog.mjs");

  run("git add changelog.json changelog.js");
  run("git commit --amend --no-edit");

  console.log("\n✓ 完成。接下来执行：git push");
} catch (err) {
  console.error("✗ 发布流程失败");
  process.exit(1);
}
