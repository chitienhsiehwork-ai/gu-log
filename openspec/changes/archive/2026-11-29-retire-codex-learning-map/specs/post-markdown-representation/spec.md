## MODIFIED Requirements

### Requirement: Markdown SHALL 忠實保留文章的閱讀語意

Markdown artifact SHALL 保留文章 title、summary、originalDate、translatedDate、source／author attribution、canonical URL、有效 status／replacement、heading hierarchy、段落、清單、引用、連結、圖片 alt／URL、程式碼、表格，以及自訂文章元件的可閱讀語意。繁中與英文 SHALL 使用各自既有內容與 canonical path；英文文章的 effective status SHALL 沿用現有由繁中來源繼承的規則。已下架文章沒有文章內容可保留，artifact SHALL 只保留 metadata、墓碑文案與來源連結。

系統 SHALL 明確投影目前 corpus 使用的 MoguNote、ShroomDogNote、Toggle、LevelUpProgress、LevelUpQuiz、AnalogyBox、Mermaid、PostImage 與 DiffBlock，也 SHALL 明確投影既有 `a.artifact-callout` 原生 JSX 階層。輸出 SHALL NOT 含 MDX import、JSX、script、layout navigation、互動 control、純裝飾 markup、hidden duplicate、U+2060 或 U+00A0。站內連結與圖片 URL SHALL 可由不具頁面 base context 的外部 client 解析。

#### Scenario: 文章含 Mogu 與 ShroomDog 註解

- **WHEN** 原文使用 MoguNote 或 ShroomDogNote
- **THEN** Markdown SHALL 以明確標示的可閱讀註解保留 speaker 與內容
- **AND** SHALL NOT 輸出 JSX tag、元件 import 或純裝飾 DOM

#### Scenario: 文章含互動與視覺元件

- **WHEN** 原文使用 Toggle、LevelUpQuiz、LevelUpProgress、Mermaid 或 DiffBlock
- **THEN** Markdown SHALL 依對應 adapter 保留能獨立理解的題目、答案／說明、進度語意、diagram source／fallback 或 diff 內容
- **AND** SHALL NOT 重複輸出 hidden content 或依賴 JavaScript 才能讀取的 controls

#### Scenario: 文章含站內連結與 Astro 處理的圖片

- **WHEN** rendered article 含相對站內連結或 build 後資產 URL
- **THEN** Markdown SHALL 輸出可從 `.md` endpoint 或獨立 client 正確解析的 URL
- **AND** 圖片 SHALL 保留 meaningful alt text 與實際可取得的 build asset URL

#### Scenario: 文章含 artifact callout

- **WHEN** 原文使用既有 `a.artifact-callout` 與固定巢狀 span 結構
- **THEN** Markdown SHALL 只輸出一個以主要 strong 文字為 label 的絕對 link，並各保留一次 callout label 與 meta
- **AND** SHALL NOT 輸出 tap／cta／icon／`aria-hidden` 裝飾或重複連結文字

#### Scenario: Kaomoji 經 rendered-only 防斷行處理

- **WHEN** rendered article 的可見文字含 remark plugin 注入的 U+2060 或 U+00A0
- **THEN** Markdown SHALL 移除 U+2060、將 U+00A0 正規化成一般空白並保留相同可見字串
- **AND** completeness gate SHALL 驗證兩種控制字元都沒有殘留

#### Scenario: 文章已 deprecated 或 retired

- **WHEN** 既有 `resolvePostStatus()` 將文章解析為 deprecated 或 retired，並可能提供 replacement
- **THEN** Markdown metadata 與開頭狀態提示 SHALL 反映相同 effective status
- **AND** replacement 存在時 SHALL 提供可解析的 replacement URL
- **AND** 英文 artifact SHALL 遵守目前由繁中來源繼承 status／replacement 的規則

#### Scenario: 文章已下架的閱讀語意

- **WHEN** 文章是 `status: taken-down`
- **THEN** Markdown SHALL 保留 title、中性摘要、日期、source 標示與 canonical URL
- **AND** SHALL NOT 輸出原本的 heading、段落、程式碼、圖片或自訂元件內容
