#!/usr/bin/env node
// Dedup fixture loader — 檢查 tribunal/fixtures/ 的 schema 與四類覆蓋。
//
// 只做 schema validation + coverage warning，不呼叫 judge。
// 退出碼：schema 違規 = 1，其他 = 0。
//
// 原本的 `--run` evaluator 會叫 fact-checker 輸出 dupCheck，但 fact-checker
// 早就沒有 dupCheck 維度，跟 Tribunal v2 一起在 retire-tribunal-v2 退場。
//
// Usage:
//   node scripts/eval-dedup-harness.mjs

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { parse as parseYAML } from 'yaml';

const FIXTURES_DIR = 'tribunal/fixtures';
const VALID_CLASSES = ['hard-dup', 'soft-dup', 'intentional-series', 'clean-diff'];
const VALID_ACTIONS = ['BLOCK', 'WARN', 'allow'];

// ---------------------------------------------------------------------------
// Fixture loader + schema validator (Level D parity)
// ---------------------------------------------------------------------------

function listYamlFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    if (statSync(p).isDirectory()) {
      out.push(...listYamlFiles(p));
    } else if (entry.endsWith('.yaml') || entry.endsWith('.yml')) {
      out.push(p);
    }
  }
  return out;
}

function validateFixture(path, data) {
  const errors = [];
  const required = [
    'inputPost',
    'corpusSnapshot',
    'expectedClass',
    'expectedAction',
    'humanReasoning',
    'sourceRef',
  ];
  for (const key of required) {
    if (!(key in data)) errors.push(`missing required field: ${key}`);
  }
  if (data.expectedClass && !VALID_CLASSES.includes(data.expectedClass)) {
    errors.push(`expectedClass "${data.expectedClass}" not in ${JSON.stringify(VALID_CLASSES)}`);
  }
  if (data.expectedAction && !VALID_ACTIONS.includes(data.expectedAction)) {
    errors.push(`expectedAction "${data.expectedAction}" not in ${JSON.stringify(VALID_ACTIONS)}`);
  }
  if (data.inputPost) {
    if (typeof data.inputPost.slug !== 'string') errors.push('inputPost.slug must be string');
    if (typeof data.inputPost.contentSnapshot !== 'string')
      errors.push('inputPost.contentSnapshot must be string');
    if (!data.inputPost.frontmatter || typeof data.inputPost.frontmatter !== 'object')
      errors.push('inputPost.frontmatter must be object');
  }
  if (data.corpusSnapshot) {
    if (!Array.isArray(data.corpusSnapshot)) {
      errors.push('corpusSnapshot must be array');
    } else {
      data.corpusSnapshot.forEach((item, i) => {
        if (typeof item.slug !== 'string') errors.push(`corpusSnapshot[${i}].slug must be string`);
        if (typeof item.contentSnapshot !== 'string')
          errors.push(`corpusSnapshot[${i}].contentSnapshot must be string`);
        if (!item.frontmatter || typeof item.frontmatter !== 'object')
          errors.push(`corpusSnapshot[${i}].frontmatter must be object`);
      });
    }
  }
  // expectedClass 與路徑子目錄一致（tribunal/fixtures/{class}/*.yaml）
  const rel = relative(FIXTURES_DIR, path);
  const dirClass = rel.split('/')[0];
  if (VALID_CLASSES.includes(dirClass) && data.expectedClass && dirClass !== data.expectedClass) {
    errors.push(
      `directory mismatch: placed in ${dirClass}/ but expectedClass is ${data.expectedClass}`
    );
  }
  return errors;
}

function loadAllFixtures() {
  const files = listYamlFiles(FIXTURES_DIR);
  const fixtures = [];
  const errors = [];
  for (const file of files) {
    let data;
    try {
      data = parseYAML(readFileSync(file, 'utf8'));
    } catch (err) {
      errors.push({ file, error: `YAML parse error — ${err.message}` });
      continue;
    }
    const validationErrors = validateFixture(file, data);
    if (validationErrors.length > 0) {
      for (const e of validationErrors) errors.push({ file, error: e });
      continue;
    }
    fixtures.push({ file, data });
  }
  return { fixtures, errors };
}

function printSchemaSummary(fixtures, errors) {
  const counts = Object.fromEntries(VALID_CLASSES.map((c) => [c, 0]));

  for (const f of fixtures) {
    counts[f.data.expectedClass] += 1;
    console.log(`  ✓ ${f.file}  (${f.data.expectedClass} → ${f.data.expectedAction})`);
  }
  for (const e of errors) {
    console.error(`  ✗ ${e.file}: ${e.error}`);
  }

  console.log(`\n--- Summary ---`);
  console.log(`Total fixtures: ${fixtures.length + errors.length}`);
  for (const c of VALID_CLASSES) {
    const n = counts[c];
    const marker = n === 0 ? '⚠️ ' : '   ';
    console.log(`${marker}${c.padEnd(22)} ${n}`);
  }

  const missing = VALID_CLASSES.filter((c) => counts[c] === 0);
  if (missing.length > 0) {
    console.log(`\n⚠️  Coverage gap — 無 fixture 的分類：${missing.join(', ')}`);
  }
  return { counts, missing };
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

function main() {
  if (process.argv.length > 2) {
    console.log(`Usage: node scripts/eval-dedup-harness.mjs`);
    process.exit(process.argv.includes('-h') || process.argv.includes('--help') ? 0 : 2);
  }
  console.log(`\n=== Dedup Eval Harness ===\n`);
  console.log(`Scanning ${FIXTURES_DIR}/ …`);

  const { fixtures, errors } = loadAllFixtures();
  printSchemaSummary(fixtures, errors);

  if (errors.length > 0) {
    console.error(`\n✗ ${errors.length} schema error(s) — 修好再跑`);
    process.exit(1);
  }
  console.log(`\n✓ 全部 fixture schema 通過`);
}

main();
