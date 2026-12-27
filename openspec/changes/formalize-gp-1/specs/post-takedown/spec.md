## MODIFIED Requirements

### Requirement: 已下架文章與它們的來源 SHALL 被 CI 棘輪鎖住

Pre-commit 與 CI SHALL 比較基準版本與新版本：基準版本已是 `taken-down` 的文章，除下述經授權撤除的舊 GP 批次外，新版本 SHALL 仍存在、仍是 `taken-down`，而且正文為空。新增的文章，以及改了 `sourceUrl` 的既有文章，來源（正規化後的網址或推文 ID）與任一下架文章相同時 SHALL 失敗，不分系列、沒有例外；比對 SHALL 找出所有相同來源的下架文章。用 `scripts/reclassify-post.mjs` 改系列、遷移清單有記而且 `sourceUrl` 沒變的改名 SHALL 算既有文章；之後替它補上缺少的語言版本（同 `ticketId`、同 `sourceUrl`）也 SHALL NOT 算新增。`sources/` 底下新增 `sources/chatgpt/` 以外的檔案時 SHALL 失敗。

#### Scenario: 自動化把全文寫回下架文章

- **GIVEN** 一篇文章在基準版本是 `taken-down`，且不是本批撤除的舊檔
- **WHEN** 一個變更把它改回 `published`、寫入正文，或刪除它
- **THEN** pre-commit 與 CI SHALL 失敗

#### Scenario: 新文章使用已封鎖的來源

- **WHEN** 一個變更新增的文章（不分系列），`sourceUrl` 與某篇下架文章相同
- **THEN** pre-commit 與 CI SHALL 失敗，並指出被封鎖的來源與下架文章

#### Scenario: 新增第三方原文擷取

- **WHEN** 一個變更在 `sources/` 底下新增 `sources/chatgpt/` 以外的檔案
- **THEN** pre-commit 與 CI SHALL 失敗

#### Scenario: 既有文章改用已封鎖的來源

- **WHEN** 一個變更把既有文章的 `sourceUrl` 改成某篇下架文章的來源
- **THEN** pre-commit 與 CI SHALL 失敗，並指出被封鎖的來源與下架文章

#### Scenario: 改系列的文章不算新增

- **GIVEN** 一篇已公開的 GP，`sourceUrl` 跟某篇下架的 GP 相同
- **WHEN** 它用 `scripts/reclassify-post.mjs` 改成 MP，遷移清單有記，`sourceUrl` 沒變
- **THEN** 棘輪 SHALL NOT 因來源封鎖而失敗
- **AND** 之後替它補上的英文版（同 `ticketId`、同 `sourceUrl`）也 SHALL NOT 失敗

#### Scenario: 不算改系列的改名或語言版本

- **WHEN** 改系列時改了 `sourceUrl`、遷移清單沒記這次改名，或新增的語言檔不屬於改系列的文章，而它的來源跟某篇下架文章相同
- **THEN** 棘輪 SHALL 把它當成新增或改了來源的文章，並因來源封鎖而失敗

#### Scenario: 撤除舊 GP 告示但繼續封鎖來源

- **GIVEN** cth 於 2026-12-28 指定撤除當時已下架的整批 GP 翻譯
- **WHEN** 移除該批檔案及原有路由
- **THEN** SHALL 只在所有原封鎖來源仍受保護時允許該批刪除，SHALL NOT 允許把下架檔改回全文或讓別批下架檔消失
- **AND** 這些來源 SHALL NOT 產生公開文章、告示、Markdown 或 JSON 文章輸出
- **AND** 既有封鎖資料 SHALL NOT 縮減；去重、pre-commit 與 CI SHALL 繼續拒絕新文章與改用這些來源的文章，不依賴票號
