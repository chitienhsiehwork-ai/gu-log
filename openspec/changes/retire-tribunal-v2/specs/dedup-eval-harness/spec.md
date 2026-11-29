## REMOVED Requirements

### Requirement: 評估輸出指標

**Reason**: 這條規範的是 `scripts/eval-dedup-harness.mjs --run`：它叫 fact-checker 輸出 Tribunal v2 的 `FactLibJudgeOutput` 與 `dupCheck` 維度，再算 per-category precision + recall。現行 fact-checker 沒有 `dupCheck`，也沒有 evaluator mode 的覆寫區塊，`--run` 跑了也拿不到判決；`FactLibJudgeOutput` 型別隨 Tribunal v2 一起刪除。沒有任何 hook、CI 或 npm script 呼叫這支腳本。

**Migration**: 題庫（`tribunal/fixtures/`）與 schema 檢查保留，`node scripts/eval-dedup-harness.mjs` 仍會驗 schema 與四類覆蓋。之後要量測新的 dedup 判定（例如 `scripts/dedup-gate.mjs`）時，在那個 change 裡重新定義評估方式與輸出指標。
