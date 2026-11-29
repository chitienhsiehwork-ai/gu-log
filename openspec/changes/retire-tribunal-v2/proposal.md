## Why

Tribunal v2（TypeScript pipeline，入口是 `pnpm tribunal:run`）是 2026-04 的實驗，之後評分改由 `scripts/tribunal.sh` 負責：VM daemon、batch runner、`/vibe-score`、CCC playbook 全部走 shell runner。v2 卻還留在 `package.json`，`gp-source-preservation` 與 `tribunal-score-persistence` 也還把它列成正式入口（#1164 第 4 節 P1）。

它其實跑不起來：`runPipeline` 先 `git checkout -b tribunal/...`，再呼叫無條件 throw 的 Stage 0 runner，結果是切到新 branch 後 exit 1；測試把 Stage 0 mock 掉，CI 看不出來。repo 裡僅有的三筆 v2 run 紀錄（`.score-loop/progress/completed/mp-290-e2e-smoke-*`）也都是失敗或逾時。留著它只會讓人以為有兩套 Tribunal，每改一條規則就要在兩邊各修一次。

## What Changes

- 刪除 v2 pipeline：`src/lib/tribunal-v2/` 的 pipeline、writer constraints、runners、adapters、progress 與 git-format，`scripts/tribunal-v2-run.ts`，`tribunal:run`、`tribunal:list`、`test:tribunal-v2` 三個 npm script，以及 `tests/tribunal-v2/` 的測試、pseudo 規格與決策筆記。
- 網站還在用的 pass bar 函式（Vibe 與 Fresh Eyes 的判定、維度歸屬、legacy 版本預設值）搬到 `src/lib/tribunal-pass-bar.ts`，只保留網站與測試用得到的部分；只有 v2 在用的 Stage 3／Stage 4 判定一起刪。
- 只有 v2 會寫的 frontmatter 欄位（`warnedByStage0`、`warnReason`、`warnOverrideComment`、`stage4Scores`）與對應的兩個橫幅元件（`Stage0WarnBanner`、`Stage4DegradedBanner`）一起刪：全站 1,259 篇文章沒有任何一篇帶這些欄位，橫幅從沒顯示過。
- 只掃 v2 型別檔裡唯一一個 `LUXURY_TOKEN` 標記的 `scripts/luxury-token-audit.sh` 與它的測試一起刪。
- `scripts/eval-dedup-harness.mjs` 的 `--run` evaluator 一起刪：它要 fact-checker 輸出 v2 的 `dupCheck` 維度，現行 fact-checker 早就沒有這個維度。題庫 `tribunal/fixtures/` 與 schema 檢查保留。
- 2026-04 的 v2 規劃文件（`.score-loop/specs/`）刪除，git 歷史保留原文。`.score-loop/progress/completed/` 的 mp-290 smoke 紀錄照 #1164 的決定等 VM 確認後再處理，本 change 不動。

## Capabilities

### Modified Capabilities

- `gp-source-preservation`：Tribunal 入口只剩 `scripts/tribunal.sh` 與委派給它的 wrapper；刪掉「Tribunal v2 評 GP」情境。
- `tribunal-score-persistence`：分數寫入與 judge key mapping 只規範 `scripts/tribunal.sh`；移除「兩套 pipeline 都要實作」。
- `extended-post-frontmatter`：選填欄位拿掉只有 v2 會寫的 `stage4Scores`。
- `dedup-eval-harness`：移除〈評估輸出指標〉；題庫位置、schema、覆蓋與凍結原則不變。

## Impact

- 讀者看到的頁面不變：橫幅與 `stage4Scores` 在現有文章裡都沒有資料，build 出來的 HTML 前後比對一致（除了 CSS／JS 資產檔名的 hash）。
- Tribunal daemon、batch runner、`/vibe-score`、gp-pipeline 不受影響，它們本來就只呼叫 `scripts/tribunal.sh`。
- 文件：`docs/tribunal-runbook.md` 拿掉 v2 入口，`scripts/vibe-scoring-standard.md` 拿掉指向 v2 型別檔的連結。
