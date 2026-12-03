## 1. 刪 v2 pipeline

- [x] 1.1 pass bar 搬到 `src/lib/tribunal-pass-bar.ts`，更新 `src/utils/tribunal-scores.ts`、`AiJudgeScore.astro` 與測試的 import
- [x] 1.2 刪 `src/lib/tribunal-v2/`、`scripts/tribunal-v2-run.ts`、`tests/tribunal-v2/`（pass bar 測試搬到 `tests/tribunal-pass-bar.test.ts`）與三個 npm script
- [x] 1.3 刪 `scripts/luxury-token-audit.sh` 與 `tests/luxury-token-audit.test.ts`
- [x] 1.4 `tests/tribunal-takedown-scope.test.ts` 拿掉 v2 入口的案例，`vitest.config.ts` 拿掉只給 v2 pseudo 檔用的排除項
- [x] 1.5 `scripts/eval-dedup-harness.mjs` 刪掉 `--run` evaluator，只留 schema 檢查；`tribunal/fixtures/README.md` 跟著改

## 2. 刪 v2 專用的 frontmatter 與橫幅

- [x] 2.1 刪 `Stage0WarnBanner`、`Stage4DegradedBanner` 與文章頁（zh-tw、en）的掛載點
- [x] 2.2 `src/content.config.ts` 刪 `warnedByStage0`、`warnReason`、`warnOverrideComment`、`stage4Scores`，更新相關測試

## 3. 文件

- [x] 3.1 `docs/tribunal-runbook.md`、`scripts/vibe-scoring-standard.md`、`scripts/lib/taken-down-posts.mjs` 拿掉 v2 入口與型別檔連結
- [x] 3.2 刪 `.score-loop/specs/` 的 v2 規劃文件

## 4. 驗證

- [x] 4.1 `pnpm run build` 前後的 HTML 除了資產 hash 完全一致
- [x] 4.2 vitest、astro check、lint 全綠
- [x] 4.3 依 `.agents/openspec-sdlc.md` 跑實作審查（review thread 與 GitHub Codex auto-review）並 archive、sync main specs
