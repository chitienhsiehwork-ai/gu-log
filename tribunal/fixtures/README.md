# tribunal/fixtures/

gu-log 重複文章判定系統的 eval harness —— 已知答案的題庫。

## 用途

- **已知答案的題庫**：之後要量測任何 dedup 判定（例如 `scripts/dedup-gate.mjs` 的改版）時，拿這裡的 `expectedClass` 當標準答案
- **Schema 檢查**：`node scripts/eval-dedup-harness.mjs` 只驗 YAML schema 與四類覆蓋，不呼叫 judge

詳細規格見 `openspec/specs/dedup-eval-harness/spec.md`。

## 目錄結構

依 `expectedClass` 分子目錄：

- `hard-dup/` — 同事件不同來源，應 BLOCK
- `soft-dup/` — 主題重疊角度有差，應 WARN + cross-link
- `intentional-series/` — 顯式聲明的系列，應 allow
- `clean-diff/` — 主題類似但有獨立貢獻，應 allow

## Fixture YAML schema

每筆 fixture 必含：

- `inputPost`: `{ slug, frontmatter, contentSnapshot }`
- `corpusSnapshot`: `[{ slug, frontmatter, contentSnapshot }, ...]`
- `expectedClass`: `hard-dup | soft-dup | intentional-series | clean-diff`
- `expectedAction`: `BLOCK | WARN | allow`
- `humanReasoning`: 多行字串
- `sourceRef`: git commit hash / PR 編號 / 決議日期

`contentSnapshot` 長度建議 200-400 字（title + summary + lead paragraph），不收全文。

GP 系列已依 `post-takedown` 下架：GP 條目的 `summary` 與 `contentSnapshot` 一律用自寫的合成摘要（開頭標「合成摘要」），不放譯文原句。

## 凍結原則

- Fixture 一旦 commit **SHALL NOT** 被 Ralph Loop / tribunal 修改
- 人類發現答案有誤 → 允許修正，commit message 以 `fix(fixture):` 開頭
- 新增 fixture → `feat(fixture):` 開頭
- 刪除過時 fixture → `chore(fixture):` 開頭

## 當前狀態

| 分類 | 筆數 | 備註 |
|---|---|---|
| `hard-dup` | 1 | `mythos-techcrunch.yaml` |
| `soft-dup` | 1 | `gemma-4-dual-post.yaml` |
| `intentional-series` | 1 | `ecc-series.yaml` |
| `clean-diff` | 2 | `simon-vs-systematicls-agentic-engineering.yaml` + `zh-en-translation-pair.yaml`（跨語言翻譯對豁免案例）|

## 歷史：Level E evaluator 已退場

Level E（`add-librarian-dupcheck`，歸檔在 `openspec/changes/archive/2026-04-22-add-librarian-dupcheck/`）曾把本題庫接上 Tribunal v2 的 `dupCheck` 維度，並用 `eval-dedup-harness.mjs --run` 算 per-category precision + recall。現行 fact-checker 沒有 `dupCheck`，Tribunal v2 也已退場（見 `retire-tribunal-v2`），所以 `--run` 一起刪掉；題庫本身留著。
