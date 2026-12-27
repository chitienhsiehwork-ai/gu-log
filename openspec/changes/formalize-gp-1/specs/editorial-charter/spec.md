## REMOVED Requirements

### Requirement: 沒有來源作者同意的整篇翻譯 MUST NOT 公開

**Reason**: 移除以特定示範文章為例外的描述，不取消同意要求。
**Migration**: 依下列通用翻譯授權規則，既有封鎖保留。

## ADDED Requirements

### Requirement: 整篇翻譯 MUST 取得來源作者同意才能公開

整篇翻譯不分系列，SHALL 只在取得來源作者同意後公開。整篇翻譯指以譯文身份呈現、承諾完整覆蓋、來源順序與原作者語氣的文章；close form 的 MP 不做這些承諾，不算整篇翻譯，升格成 GP 也一樣。沒有同意紀錄的既有 GP 翻譯 SHALL 依 `post-takedown` 下架成墓碑頁；依授權撤除舊網址後仍須封鎖來源。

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
