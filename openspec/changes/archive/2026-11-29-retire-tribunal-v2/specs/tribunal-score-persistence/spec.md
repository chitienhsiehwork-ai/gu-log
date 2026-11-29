## MODIFIED Requirements

### Requirement: Judge PASS 後分數寫入 frontmatter

Tribunal pipeline 在每個 judge stage 判定 PASS 後，SHALL 立即呼叫 frontmatter 寫入函式，把該 judge 的分數寫入文章 MDX 的 `scores:` 區塊。

寫入 SHALL 包含該 judge 的 version-owned 維度分數（0-10 整數）、floored composite `score`、ISO 8601 `date` 與使用的 `model` label。

GP 在 Tribunal 只評分（`gp-source-preservation`），所以對 GP，每個 judge stage 判定後不論 PASS 或 FAIL 都 SHALL 寫入分數，前一個 judge FAIL 時其餘 judge SHALL 照樣評分；升格後的 GP 上不上首頁依 `publish-bar-visibility`，不要求每一關都 PASS。Tribunal 的每個入口（`scripts/tribunal.sh`，以及委派給它的 wrapper）對 GP 都 SHALL 跑完每一關並寫入每一關的分數。

#### Scenario: Vibe scorer PASS 後分數出現在 version 9+ frontmatter

- **WHEN** `tribunalVersion >= 9` 的 vibe-scorer stage 判定 PASS
- **THEN** `scores.vibe` SHALL 包含 `persona`、`moguNote`、`vibe`、`narrative`、`score`、`date`、`model`
- **AND** SHALL NOT write `clawdNote` or Vibe-owned `clarity`
- **AND** 所有維度分數 SHALL 為 0-10 的整數

#### Scenario: Vibe scorer PASS 後分數出現在 version 8 frontmatter

- **WHEN** `tribunalVersion <= 8` 的 vibe-scorer stage 判定 PASS
- **THEN** `scores.vibe` SHALL 包含 `persona`、`moguNote`、`vibe`、`clarity`、`narrative`、`score`、`date`、`model`
- **AND** SHALL NOT write `clawdNote`
- **AND** 所有維度分數 SHALL 為 0-10 的整數

#### Scenario: Fact checker PASS 後分數出現在 frontmatter

- **WHEN** tribunal 的 fact-checker stage 判定 PASS
- **THEN** `scores.factCheck` SHALL 包含該版本要求的 fact dimensions、`score`、`date`、`model`

#### Scenario: 中途失敗只有部分分數

- **WHEN** 一篇非 GP 文章的 vibe-scorer 和 librarian 已 PASS，但 fact-checker FAIL
- **THEN** frontmatter SHALL 包含 `scores.vibe` 和 `scores.librarian`
- **AND** SHALL NOT 包含 `scores.factCheck`
- **AND** 頁面 SHALL 渲染已有的兩個 judge badge

#### Scenario: GP 有評審沒過仍寫入全部分數

- **WHEN** 一篇 GP 的 librarian FAIL，其餘 judge 的判定不論 PASS 或 FAIL
- **THEN** 其餘 judge SHALL 照樣評分
- **AND** frontmatter SHALL 包含四個 judge 的分數，`scores.librarian` 為沒過的那次分數
- **AND** GP 正文 SHALL NOT 改變
- **AND** 該次 Tribunal SHALL 以失敗結束

### Requirement: Judge key mapping

Pipeline SHALL 維護 stage name → frontmatter key 的對應表：

| Pipeline stage name | Frontmatter key |
| ------------------- | --------------- |
| `vibe-scorer`       | `vibe`          |
| `fact-checker`      | `factCheck`     |
| `fresh-eyes`        | `freshEyes`     |
| `librarian`         | `librarian`     |

Canonical runner `scripts/tribunal.sh` SHALL 使用此 mapping；委派給它的 wrapper（例如 `tribunal-all-claude.sh`）因此沿用同一份 mapping。

#### Scenario: Canonical runner 使用正確的 frontmatter key

- **WHEN** `scripts/tribunal.sh` 的 `run_stage()` 處理 `fact-checker` stage
- **THEN** 寫入 frontmatter 時 SHALL 使用 key `factCheck`（不是 `fact-checker`）

#### Scenario: 不認識的 stage name 不寫入

- **WHEN** pipeline 遇到不在 mapping 表中的 stage name
- **THEN** SHALL 跳過 frontmatter 寫入
- **AND** SHALL 記錄警告訊息

## REMOVED Requirements

### Requirement: 兩套 pipeline 都要實作

**Reason**: Tribunal v2 TypeScript pipeline（`pipeline.ts`、`pnpm tribunal:run`）已退役並刪除；它一跑就在 Stage 0 丟例外，從沒在正式環境寫過分數。分數寫入只剩 `scripts/tribunal.sh` 一個實作，〈Judge PASS 後分數寫入 frontmatter〉已經涵蓋它。

**Migration**: 需要寫分數就跑 `bash scripts/tribunal.sh <file>`（daemon、batch runner 與 legacy wrapper 都委派給它）。
