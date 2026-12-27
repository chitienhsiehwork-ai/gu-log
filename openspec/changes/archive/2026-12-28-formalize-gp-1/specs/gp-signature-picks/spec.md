## MODIFIED Requirements

### Requirement: GP 列表 SHALL 只列公開的招牌文章，首頁沒有能放的 GP 時不顯示 GP 區

GP 系列頁（`/gu-log-picks`、`/en/gu-log-picks`）與首頁的 GP 區 SHALL 只列公開的 GP，排除下架墓碑，不得按特定票號排除。首頁 SHALL 只在至少有一篇過 publish bar、能上首頁的 GP 時輸出 GP 區，最多放最新的 3 篇；一篇都沒有時，首頁 SHALL NOT 輸出 GP 區。GP 系列頁 SHALL 一律回 200，沒有可列的 GP 時顯示中性的空狀態。

#### Scenario: 讀者開啟 GP 系列頁

- **WHEN** 讀者開啟 `/gu-log-picks` 或 `/en/gu-log-picks`
- **THEN** 頁面 SHALL 回 200，列出所有公開的 GP，SHALL NOT 列出墓碑

#### Scenario: GP 系列頁沒有可列的文章

- **WHEN** 沒有可列的 GP，讀者開啟 GP 系列頁
- **THEN** 繁中頁 SHALL 顯示「還沒有招牌文章。」，英文頁 SHALL 顯示 "No signature picks yet."
- **AND** 頁面 SHALL NOT 宣稱 GP 暫停或改版中

#### Scenario: 首頁沒有能放的 GP

- **WHEN** 沒有任何過 publish bar、能上首頁的 GP，讀者開啟繁中或英文首頁
- **THEN** 首頁 SHALL NOT 輸出 GP 區的標題、副標、空狀態或「查看全部」
- **AND** 其他系列的區塊 SHALL 照常顯示

#### Scenario: 首頁有能放的 GP

- **WHEN** 至少有一篇過 publish bar、能上首頁的 GP
- **THEN** 首頁 SHALL 顯示 GP 區，最多放最新的 3 篇
