## REMOVED Requirements

### Requirement: 沒有來源作者同意的整篇翻譯 MUST NOT 公開

**Reason**: 移除以特定示範文章為例外的描述，不取消同意要求。
**Migration**: 依下列通用翻譯授權規則，既有封鎖保留。

## ADDED Requirements

### Requirement: 整篇翻譯 MUST 取得來源作者同意才能公開

各系列整篇翻譯 SHALL 先取得原作者同意才可公開。整篇翻譯以譯文呈現，承諾保留全文、順序和作者語氣。close form 的 MP 沒有這些承諾，升格 GP 也不算翻譯。未獲同意的既有 GP 翻譯依 `post-takedown` 下架，獲准撤除告示後仍須封鎖來源。

#### Scenario: 沒有同意紀錄的整篇翻譯

- **WHEN** 任何系列的文章以整篇翻譯呈現，而且沒有來源作者同意的紀錄
- **THEN** 它 SHALL NOT 公開
- **AND** 既有的 GP 翻譯 SHALL 以墓碑頁下架

#### Scenario: 自寫評論不屬於整篇翻譯

- **WHEN** 文章以作者自己的聲音解說研究、附來源，不承諾翻譯全文
- **THEN** 本要求 SHALL NOT 依票號或引用來源而擋下它

#### Scenario: close form 不算整篇翻譯

- **WHEN** 一篇 close form 的 MP 要公開，或它之後升格成 GP
- **THEN** 本要求 SHALL NOT 擋下它
