## MODIFIED Requirements

### Requirement: 已下架文章與它們的來源 SHALL 被 CI 棘輪鎖住

Pre-commit 與 CI SHALL 鎖住基準版的下架檔：除下述獲准撤除的舊 GP 批次外，檔案須存在、維持 `taken-down`、正文為空。新增或改 `sourceUrl` 的文章若命中下架來源（正規化網址、推文或影片 ID），SHALL 列出所有命中並拒絕，不分系列。遷移清單有記且來源未變的改系列及其同票號、同來源補譯不算新增。`sources/` 除 `sources/chatgpt/` 外 SHALL NOT 新增檔案。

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

- **WHEN** 依 2026-12-28 授權撤除當時整批已下架的 GP 翻譯
- **THEN** SHALL 只准刪除此批，仍禁止回填正文；不再輸出該批頁面、告示、Markdown 或 JSON
- **AND** 來源封鎖 SHALL NOT 縮減，去重、pre-commit 與 CI SHALL 繼續按來源而非票號拒絕新增或改用者
