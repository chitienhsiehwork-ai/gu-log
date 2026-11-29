## Context

`scripts/tribunal.sh` 是唯一實際在跑的 Tribunal runner（`codex-tribunal-runtime` 已把它定為 canonical entrypoint）。Tribunal v2 留下兩樣還有人用的東西：網站評分卡與 publish bar 用的 pass bar 函式，以及兩個從沒顯示過的橫幅。#1164 把「退役或修好」列為 agent 自決項目，推薦退役。

## Goals / Non-Goals

**Goals:**

- 刪掉跑不起來的 v2 pipeline 與它的入口、測試、文件，spec 不再把它列為入口。
- 網站行為完全不變：評分卡、publish bar、精修中 badge 的判定照舊。

**Non-Goals:**

- 不改 `scripts/tribunal.sh` 的任何行為與門檻。
- 不刪 `tribunal-all-claude.sh`、`vibe-scorer.sh` 兩個 legacy wrapper：`codex-tribunal-runtime` 承諾保留它們給既有 automation，要刪得先確認 Tribunal VM 的 systemd、cron 沒在用。
- 不動 `.score-loop/progress/completed/` 的 smoke 紀錄與 `scores/tribunal-progress.json`。

## Decisions

- **pass bar 搬到 `src/lib/tribunal-pass-bar.ts`，不留在 `tribunal-v2/` 底下。** 路徑帶 v2 會讓人以為整套 v2 還活著。門檻數字直接寫在模組裡（Vibe：composite 與單一維度 ≥ 8、至少一維 ≥ 9；Fresh Eyes：≥ 8），不再經過 v2 的 `PASS_BARS` 常數表；`tests/tribunal-pass-bar-parity.test.ts` 繼續鎖住它跟 `tribunal.sh` 一致。
- **只保留有呼叫端的函式。** `checkFinalVibePassBar`（Stage 4 退步判定）與 `checkFactLibPassBar`（要求早已不存在的 `dupCheck`）只有 v2 pipeline 在用，跟著刪；對應測試一起刪，其餘測試原樣搬到 `tests/tribunal-pass-bar.test.ts`。
- **橫幅與 frontmatter 欄位一起刪，而不是留著備用。** 這些欄位只有 v2 會寫，v2 刪掉後沒有任何寫入端；留著 schema 會讓人以為還有流程在產生它們。posts schema 是 `strictObject`，日後若有文章再帶這些欄位，build 會直接報錯，不會默默接受；目前沒有文章帶它們，所以不影響現有內容。

## Risks / Trade-offs

- [VM 或其他機器上有人手動跑 `pnpm tribunal:run`] → 它本來就會在 Stage 0 失敗，刪掉不會讓原本能用的流程壞掉；runbook 已寫明一律跑 `bash scripts/tribunal.sh <file>`。
- [日後想做 Stage 0 價值評估或 Stage 4 退步追蹤] → 設計與實作都在 git 歷史裡，要恢復就開新 change，從 `tribunal.sh` 的架構重新設計，不直接復活 v2。
