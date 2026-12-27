## MODIFIED Requirements

### Requirement: Migration SHALL preserve numeric article identity and pair integrity

初次品牌遷移 SHALL 維持每一篇的數字編號、雙語一致的票號與基底 slug。只有下述一次性的 GP 重新起算可重用已撤除編號。一般更正或改系列仍 SHALL 使用新系列的下一號，依 `gp-signature-picks` 透過 `scripts/reclassify-post.mjs` 一起移動兩種語言，舊網址只指向新的正式文章。

#### Scenario: Existing SP pair migrates to GP

- **GIVEN** 初次遷移時舊系列繁中、英文皆為第 165 號
- **WHEN** 遷移至 GP
- **THEN** 兩語 SHALL 同為 GP-165，檔名基底都是 `gp-165-`，該次遷移不得把號碼給其他文章

#### Scenario: Counter namespace migrates

- **WHEN** 初次遷移計數器
- **THEN** 新系列 SHALL 沿用原有下一號，SHALL NOT 接受舊系列的鍵名

#### Scenario: Later reclassification allocates a new identity

- **WHEN** 日後將已發布的 GP 或 MP 改系列
- **THEN** 新文章 SHALL 消耗目標系列的下一號，中英對應同一編號
- **AND** SHALL NOT 重新分配被撤換的號碼，先前的網址 SHALL 直接指向新的對應語言版本

#### Scenario: 重新起算招牌系列

- **WHEN** 依 2026-12-28 的決定撤掉舊 GP 文章，保留技術寫作一篇
- **THEN** 中英 SHALL 同為 GP-1，改用主題網址；下個編號 SHALL 為 GP-2，其他系列計數 SHALL 不變
- **AND** 兩語的舊文章頁、示範網址及該批全部歷史文章別名 SHALL NOT 轉址或被重用
- **AND** 現行文章 SHALL NOT 留下指到舊 GP 的連結或取代關係，避免指向未來同號文章
- **AND** 機械清理舊引用 SHALL NOT 使其他正文變動略過內容檢查
