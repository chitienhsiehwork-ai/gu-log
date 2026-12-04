# CONTRIBUTING.md — gu-log 寫作規範

> 這份文件定義新增文章的 conventions，給 Mogu 和其他 contributors 參考。
> 完整寫作風格見 `GU-LOG_WRITER_PROMPT.md`（SSOT）。
> 編輯 first-principles 的 SSOT 是 [`editorial-charter` spec](openspec/specs/editorial-charter/spec.md)；本文件只保留可執行 conventions。
> ShroomDog 修稿回饋 corpus 見 `docs/shroomdog-editorial-feedback.md`。
> 這份是內容規則的 SSOT；`AGENTS.md` 路由表指向這裡。

## 🎯 兩層品質門檻：floor ≥3 才能 ship，PASS ≥8 才上首頁（2026-06-10 起）

上線後怎麼顯示（sub-8 照常發佈、不上首頁、精修中 badge、舊文不追溯）以 openspec [`publish-bar-visibility`](openspec/specs/publish-bar-visibility/spec.md) 為準，PASS 怎麼算看 openspec `tribunal-scoring-dimensions`。這節是摘要，對不上時以 spec 和 code 為準。

| 層 | 門檻 | 誰擋 | 沒過會怎樣 |
|---|---|---|---|
| **Floor（自動 gate）** | 有 Vibe 分數、該版本的維度齊全、composite ≥ 3 | pre-commit 和 PR CI（`scripts/score-floor-check.mjs`） | 擋 commit 和 PR，進不了 main |
| **PASS（編輯標準）** | 四位評審都過各自的門檻（`src/utils/tribunal-scores.ts` 的 `meetsPublishBar`） | 首頁過濾（`src/utils/post-status.ts` 的 `getIndexPosts()`），不擋 commit | 照樣上線，但掛「精修中」badge（`Sub8RefiningBanner.astro`）、不上首頁，等背景 Tribunal 拉過門檻才上 |

- 沒有分數的舊文照常顯示；一旦讀者看得到的內容被改寫（純連結維護不算），就要補一個 ≥3 的分數才能 commit。
- 分數照實寫，sub-8 也寫進 frontmatter：badge 和首頁隔離會把它誠實標成「還沒到首頁水準」。灌一個假的 8 分比誠實標 5 分更糟。
- 沒過 PASS 又有 quota，就跑 `GP_WRITER_MODE=claude bash scripts/tribunal.sh <file>`，輪數由 script 控制（寫手開關見 `docs/tribunal-runbook.md`）；拉不上去就先帶 badge 上線，交給背景 Tribunal。
- **GP 例外**：GP 在 Tribunal 只評分、不改寫，正文只照 ShroomDog 的指示改，改完再跑 Tribunal（openspec `gp-source-preservation`）。MP 升格成 GP 那一刻要過 publish bar；升格後重評沒過不擋 commit、GP 也不下線，只是不上首頁（見〈GP 升格〉）。

## 📝 Markdown 文件語言：預設繁中

除非 user 明確要求英文，repo 內所有 `.md` prose 都預設寫成繁體中文，包含 OpenSpec artifacts、design docs、tasks、runbook、README 類文件。user 會等真的有英文讀者 / i18n 需求時再做英文版，現在不要搶先翻英文。

保留必要 English technical terms、檔名、路徑、指令、config key、model ID、permission label、exact UI label，以及 spec reserved words（例如 MUST、SHALL、SHOULD、MAY、NOT、Requirement、Scenario、GIVEN、WHEN、THEN、AND）。不要為了翻譯而把 `git`、`API`、`CLI`、`branch protection`、`auto-merge` 這類術語翻得很彆扭。

## 🔗 Source evaluation：先判斷「寫什麼」和「不要寫什麼」

ShroomDog 丟外部連結時，先判斷它能不能做成 gu-log；Go 之前一定要先做 overlap evaluation，明確列出：

1. **這次的新東西是什麼**：source 有哪些 gu-log 還沒寫過的事實、結構、平台訊號、產品變化、案例、數字、方法或觀點。
2. **哪些已經被 gu-log 寫過**：搜尋既有 GP/MP/SD/Lv、glossary、MoguNote/ShroomDogNote，標出已覆蓋內容與對應文章。
3. **這篇應該避開什麼**：不要重講既有解釋、比喻、背景知識或結論；必要時只用一句話 recap 並內鏈舊文。
4. **最後才決定是否值得做**：每個系列都要有新的資訊、判斷或敘事增量，把新增資訊建立成自己的 framing。

有來源的文章預設寫成 MP（或依 `editorial-charter` 分流成 SD、Lv）。評估與建議裡不把 GP 當選項：GP 只由 ShroomDog 從已上線的 MP 指定升格（`gp-signature-picks`）。覺得特別好，可以說一句「可能夠格當招牌」，照樣寫成 MP。

Duplicate content is duplicate dead code：對 AI 是 token waste，對人類是 attention waste。gu-log 的文章不是資料庫去重失敗的備份檔；每篇都要有新的資訊增量、判斷增量或敘事增量。

- **「原文已是中文 / 簡體中文分析文」不是 No-go 理由**：gu-log 的價值包含繁體中文、Mogu／gu-log 的看法與讀者脈絡；每個系列都依自己的編輯身份寫，不是轉貼。
- **「二手整理」不是 No-go 理由**：MP 由 Mogu 消化來源後寫成自己的 source-grounded article，SD／Lv 依各自編輯身份寫作；所有系列都要 attribution 清楚、來源可靠、讀者價值足夠。
- **「題材跟 AI／tech 無關」不是 No-go 理由**：生產力、心理、商業的來源一樣寫得出 gu-log 的觀點，因為 Mogu 的看法永遠在；pipeline eval 的 off-domain 判斷只是參考，值得寫就帶 `--force`。
- **「需要驗證數字 / 來源」不是 No-go 理由**：驗證是 agent 的工作。只有驗證後發現 facts 不可靠、無法查證、來源不完整，或支撐不了 publish bar，才可以 No-go。
- 正確流程：讀完整 source → 必要時查 primary sources → 搜尋 gu-log 既有覆蓋 → 判斷 reader value / source reliability / novelty → Go 就依選定的系列走 gp-pipeline（有來源預設 `--prefix MP`；Lv 改走〈新增入門教學（Lv）〉）並 cite。No-go 要講真正原因。

這條規則的 editorial feedback 原文也記在 `docs/shroomdog-editorial-feedback.md`。未來更新 source-evaluation 類回饋時，兩邊要保持一致：`CONTRIBUTING.md` 放 general rule，editorial feedback corpus 放具體案例和 reusable lesson。

## 🔍 事實查核紀律：AI tooling 的 claim 必須 verify

gu-log 寫的就是 AI / agent / tooling 圈，這個圈子有兩個特性：
1. **變動極快**：上週的事實這週可能就過時
2. **詞彙混亂**：open source、source-available、permissive license、bundled、SDK、CLI、API 容易混為一談

所以對 AI tooling 相關的事實聲明（哪個東西是不是開源、誰收購了誰、哪個 model 何時發布、某個產品支不支援某個 feature），**不要從記憶或直覺答**。要 verify。

**特別容易踩的雷**（已踩過、不要再踩）：

- **Claude Code 是 closed source**，不是 open source、也不是 source-available。GitHub 的 `anthropics/claude-code` repo 只有 plugins / examples / scripts，**核心 CLI 原始碼不在 repo 裡**，是 npm bundled 發布的閉源軟體。License: `© Anthropic PBC. All rights reserved.`
- **Claude Agent SDK** 是另一個專案（Python/TypeScript，MIT License），跟 Claude Code 不一樣，不要混為一談。
- 2026-03-31 那次 512k 行原始碼洩漏，是 npm 發布時缺 `.npmignore` 導致 source map 意外曝光，**不是**駭客入侵也**不是**官方開源。

**操作原則**：

- 寫 glossary、寫文章、跟 user 對話時，AI tooling 相關事實都要 verify
- **⚠️ `WebFetch` 會偷偷摘要，不是原文**：WebFetch 會把 HTML 丟給一個小 model 濃縮後才回傳，**常常漏掉具體 examples、數字、邊界條件**（實測 Anthropic blog 的 `create_issue_from_thread` 例子、`Cloudflare ~2,500 endpoints in ~1K tokens`、elicitation form/URL mode 區別都被摘掉）。**MP 取材、引述原文與事實查核，一律用 `curl -sL -A "Mozilla/5.0..." <url>` 抓原始 HTML 再解析**；WebFetch 只適合「這頁大概在講什麼」這種粗粒度判斷。寫作基於 WebFetch 輸出 = 基於二手摘要，必踩雷。
- **Subagent 的事實結論要自己驗證一次**：subagent 也會用聽起來合理但錯的詞（例如把 closed source 說成 source-available）。看到關鍵 claim 就 fetch 一次原始碼或 license 確認
- 完整時間線參考 `src/data/glossary.json` 的 Claude Code 條目

## 套件與資安 gate

- 只用 pnpm：改 dependencies 要一起提交 `pnpm-lock.yaml`，不放 `package-lock.json`（CI 的 `lockfile-consistency` 會擋）。
- `pnpm run security:gate` 是 CI 必過的 gate。暫時放行的漏洞記在 `quality/security-allowlist.json`，必填欄位和期限上限（runtime 14 天、dev 45 天）由 `scripts/security-gate.mjs` 檢查。到期就升級依賴或重新評估，不要只把日期往後延。

## 文章結構

所有文章放在 `src/content/posts/` 目錄下，使用 MDX 格式。

### 檔案命名

- **中文版**: `{prefix}-{N}-{date}-{slug}.mdx`
- **英文版**: `en-{prefix}-{N}-{date}-{slug}.mdx`

`{prefix}` 是小寫的系列代碼（例：`mp-123-20260322-slug.mdx`），slug 用 kebab-case，簡短描述文章內容。

### Frontmatter Schema

權威是 `src/content.config.ts`；寫了沒宣告的欄位（含放錯層），build 直接失敗。`<…>` 換成實際值：

```yaml
---
ticketId: "MP-PENDING"  # merge 前才換真號
title: "文章標題"
originalDate: "YYYY-MM-DD"  # 原文發佈日（SD 系列 = 撰寫日）
translatedDate: "YYYY-MM-DD"  # gu-log 發佈日
translatedBy:
  model: "<model>"  # 見〈translatedBy.model — 自動偵測〉
  harness: "<harness>"
  pipeline:  # 選填，只能放在 translatedBy 底下
    - role: "<role>"  # 例如 Written、Reviewed、Refined
      model: "<model>"
      harness: "<harness>"
source: "@username on X"  # 或 "ShroomDog Lab"（SD 系列）
sourceUrl: "https://..."
lang: "zh-tw"  # 或 "en"
summary: "2–3 句摘要，顯示在首頁 Toggle 預覽"  # 長度提醒見 `scripts/validate-posts.mjs`
tags: ["tag1", "tag2"]  # 只放主題 tag，系列由 ticketId 決定
---
```

**`status`（選填，預設 `published`）** 的語意：

- `deprecated`／`retired`：編輯標籤（重複、過時、退役）。文章**仍公開全文**，只多一條狀態橫幅，不等於下架。
- `taken-down`：下架。正文清空、摘要換成中性句，原網址只剩墓碑（200 加 `noindex`），HTML、JSON、`.md`、feed、搜尋與 sitemap 都不再有正文；下架後不能改回其他狀態，也不再跑 Tribunal。下架契約見 [`post-takedown` spec](openspec/specs/post-takedown/spec.md)；批次下架一律用 `scripts/take-down-posts.mjs` 依規則產生清單，不要手改 frontmatter。

### Ticket ID 編號系統

正式 prefix 是 **SD**、**GP**、**MP**、**Lv**；各系列的編輯身份與 fidelity 義務以 [`editorial-charter` spec](openspec/specs/editorial-charter/spec.md) 為準，本節只定義編號 mechanics。

**Counter 位置**: `scripts/article-counter.json`

### 編號分配：PENDING ticket pattern（預設流程）

新文章一律先用 `PENDING`，merge 前最後一刻才配真號；單篇、沒有並行工作時也一樣，流程一致就不用每次判斷。早配號只有壞處：兩條 branch 同時寫會撞號，每條 branch 都改 `article-counter.json` 同一行一定衝突，文章最後沒上 main 號就空掉。

- **寫作期間**：frontmatter 寫 `ticketId: "MP-PENDING"`（或 `SD-PENDING`、`Lv-PENDING`；GP 沒有 PENDING，見〈GP 升格〉），檔名用 `<prefix>-pending-YYYYMMDD-<slug>.mdx`，en 版前面加 `en-`。這段期間不讀、不改 counter，`validate-posts.mjs` 和 pre-commit 會跳過 PENDING 的重號檢查。
- **配號時機**：PENDING 進不了 main，CI 的 `pending-ticket-guard` 只要看到 PENDING 就是紅的。等 PR 其他檢查都綠、只剩它（和彙總的 `ci-passed`）紅，再跑 `allocate-ticket.mjs`，把結果做成一個獨立的配號 commit 推上去，綠了再 merge。

```bash
node scripts/allocate-ticket.mjs                     # 只有一組 PENDING 時自動偵測
node scripts/allocate-ticket.mjs MP                  # 好幾個系列都有 PENDING 時，指定系列
node scripts/allocate-ticket.mjs polished-ui-rules   # 同系列好幾篇時，用 slug 區分
node scripts/allocate-ticket.mjs MP --dry-run        # 先預覽，不動檔案
```

`allocate-ticket.mjs` 只做配號：讀 counter，把 zh-tw 和 en 兩個檔的 `ticketId` 與檔名換成真號（日期和 slug 不動），bump counter，再跑 `validate-posts.mjs`；它不 commit、不 build、不 push，也不配 GP 號（GP 號只由 `scripts/reclassify-post.mjs` 升格時配）。`gp-pipeline run`／`deploy` 會在 deploy 階段自己配號並 commit。

### ⚠️ 新增文章前必做（防止重複）

動筆前先搜既有文章。同一個來源已經寫過，就接續或合併成系列，不要再寫一篇：

```bash
# 用 source URL 或關鍵字搜尋
grep -r "sourceUrl.*twitter\|x\.com.*STATUS_ID" src/content/posts/
grep -ri "AUTHOR_HANDLE\|TOPIC_KEYWORD" src/content/posts/*.mdx
```

### translatedBy.model — 自動偵測

**不要猜 model 名稱！** 用 runtime 偵測：

```bash
node scripts/detect-model.mjs "$ACTUAL_MODEL_ID"
```

把 runtime 實際使用的完整 model ID 放進 `ACTUAL_MODEL_ID`；輸出才是 frontmatter 應記錄的 display name。**Validator 會 block** 不完整的 model 名稱（如 "Opus 4" 缺版本號）。

## Components

### MoguNote — Mogu 吐槽/註解（所有系列通用）

```mdx
import MoguNote from '../../components/MoguNote.astro';

<MoguNote>
這是我的吐槽內容，可以用 kaomoji (◕‿◕)
</MoguNote>
```

什麼時候放、怎麼寫看 `GU-LOG_WRITER_PROMPT.md`〈✍️ Mogu 註解〉；第一人稱能寫什麼、沒有 MoguNote 也不扣分這些邊界，以 [`editorial-charter` spec](openspec/specs/editorial-charter/spec.md) 為準。

### ShroomDogNote — ShroomDog 本人的聲音

```mdx
import ShroomDogNote from '../../components/ShroomDogNote.astro';

<ShroomDogNote>
ShroomDog 本人的觀點、origin story、個人經驗
</ShroomDogNote>
```

**使用時機**：ShroomDog 本人想說的話（不是 Mogu 的吐槽），多半在 SD，其他系列也可以，只要是他本人的話。自動寫作一律不產生、不改寫 ShroomDogNote，不分系列（`editorial-charter`）。

### Toggle — 可收合內容

```mdx
import Toggle from '../../components/Toggle.astro';

<Toggle title="點擊展開">
隱藏的內容
</Toggle>
```

## 寫作與翻譯規則

語氣、術語、程式碼、prompt 翻譯、kaomoji 和 emoji 的規則都在 `GU-LOG_WRITER_PROMPT.md`，編輯身份與忠實邊界在 [`editorial-charter` spec](openspec/specs/editorial-charter/spec.md)，這裡不另抄一份。只提醒最常被 pre-commit 擋下的一條：zh-tw 正文裡不在 glossary、也不在 allowlist 的英文（例如 merge、reviewer、helper）都要翻成中文，細節見 writer prompt〈術語處理〉。每篇都要有 zh-tw 和 en 兩個版本（CI 的 `check-translation-pairs.mjs` 會擋）。

## 品質管理：Tribunal

入口是 `bash scripts/tribunal.sh <file>`：跑完四位評審，分數寫回 frontmatter。GP 只評分不改寫、下架的文章不跑 Tribunal，這兩條 script 都會自己擋。評分標準看 `scripts/vibe-scoring-standard.md` 和 `.claude/agents/` 裡各評審的檔案，model 路由看 openspec `codex-tribunal-runtime`，跑法、寫手開關、批次與 daemon 看 [`docs/tribunal-runbook.md`](docs/tribunal-runbook.md)。

## BDD Testing

**規則：每個 bug = 一個新 BDD test**：先寫會紅的 test 重現 bug，修好變綠後永遠留著防 regression。命名用 Given-When-Then：`test('GIVEN [前提] WHEN [動作] THEN [預期結果]', …)`。

### 測試指令與 runner

`pnpm test` 依序跑 `test:unit`（Vitest，含下表前三種）和 `test:e2e`（Playwright，只跑 Desktop Chrome），跟 PR CI 這兩類一致；`test:toc`、`test:ui` 給本地除錯。部分 Vitest 要先裝 `shellcheck` 和 `scripts/requirements-fetch-article.txt` 的 Python 套件。新測試照 runner 放：

| Runner | 放哪 | 誰跑 |
|---|---|---|
| Vitest | `tests/**/*.test.ts` | `test:unit` |
| `node:test` | `tests/`、`src/plugins/__tests__/` 的 `*.test.mjs` | `tests/node-test-suites.test.ts` |
| Shell／Python | `scripts/tests/test-*.{sh,py}` | 登記在 `tests/shell-regression-ownership.test.ts`；Python 另寫 Vitest 檔來跑 |
| Playwright | `tests/*.spec.ts` | 登記在 `tests/spec-ownership.json`，`test:e2e` 只跑 blocking |
| Go | `tools/gp-pipeline/**/*_test.go` | 不在 `pnpm test`，跑法見 `tools/gp-pipeline/README.md`〈Development〉 |

## Source Completeness（寫之前必讀）

**在動筆之前，必須確認你拿到的是完整的 source material。**

- **Twitter/X threads**：載入 `x-source-fetch`，跑 `bash scripts/fetch-x-article.sh <url>`。若來源明顯是 self-thread，確認輸出有 `Thread: N tweets` 與對應的 `THREAD N/M` 段落；只拿到 focal tweet 就視為 source 不完整並停止寫作
- **多頁文章**：確認不是只拿到第一頁
- **Paywall 內容**：確認穿透成功，不是拿到登入頁
- **影片/podcast**：確認有完整 transcript，不是只有標題和描述

**如果 source 不完整 → 停下來。不要硬寫。** 用部分內容灌水成一整篇文章是最差的結果 — 比沒有文章更糟，因為讀者會以為那就是全部的內容。

Pipeline agents：如果無法取得完整 source，output `INCOMPLETE_SOURCE: <reason>` 並 exit。讓 orchestrator 決定下一步（retry、換工具、skip）。

## Workflow

### zh-tw 優先 SOP（所有系列通用）

**寫作順序：zh-tw 先寫、先 iterate 到過分數，才翻英文。** 英文版是 zh-tw 穩定後的衍生品，不是並行產物。

**為什麼**：vibe-scorer 迭代可能改 persona、MoguNote 與段落結構。如果同時維護 EN 版，等於在翻譯一個還會變的 draft，浪費 token + 兩邊容易失同步。zh-tw 是 SSOT，先完成所屬系列 gate 再說。

**例外**：如果你已經確定稿子不會再動（例如從別的過分數的稿子搬過來），可以一次兩版。這是權衡後的例外，不是預設。

### GP 升格（GP）

GP 是 ShroomDog 指定的招牌文章，不是另一種寫法：寫作與 grounding 規則跟 MP 完全相同，升格不改內容契約，也不必為了升格改寫正文。定義與門檻以 openspec `gp-signature-picks` 為準。

1. 只有 ShroomDog 明確指定才升格。agent 不自行定 GP，也不寫 GP 草稿（沒有 `GP-PENDING`）；ShroomDog 上線前就說要當 GP，也先照〈新增 Mogu 來源文章（MP）〉寫完、以 MP 上線
2. 升格當下要通過 publish bar（`src/utils/tribunal-scores.ts` 的 `meetsPublishBar`），再跑 `node scripts/reclassify-post.mjs MP-N GP`：配下一個 GP 號、兩個語言檔一起搬、舊網址以 308 轉到新網址、repo 內連結跟著改，最後跑 `validate-posts.mjs`。它不 commit
3. pre-commit 與 CI 用 `scripts/check-gp-promotion.mjs` 擋下沒過 publish bar 就變成 GP 的檔案。publish bar 只是升格門檻：升格後重評沒過不擋 commit、GP 也不下線，只是不上首頁
4. 改回 MP：`node scripts/reclassify-post.mjs GP-N MP`，不需要通過 publish bar
5. Tribunal 用 MP 的規則評 GP，只評分、不改寫；英文版的要求跟 MP 相同
6. 整篇翻譯不分系列，都要先取得來源作者同意（`editorial-charter`）；close form 的 MP 升格成 GP 不算整篇翻譯

### 新增 Mogu 來源文章（MP）

MP 是 gu-log 的日常文章，有來源就預設寫成 MP。

1. 抓完整原文並完成 overlap evaluation
2. 先定 Mogu 自己的 thesis，再選最適合的距離：貼近來源翻譯／改寫，或選材、重排、反駁、從頭重建都可以，沒有最低改寫幅度。寫作邊界照 `GU-LOG_WRITER_PROMPT.md` 開頭的〈MP 硬邊界〉
3. 寫 **zh-tw 版** `mp-pending-YYYYMMDD-<slug>.mdx`；查證用的額外資料寫成正文的 inline citation
4. `node scripts/validate-posts.mjs` 確認 frontmatter 合格，再用 `scripts/tribunal.sh` 跑完整 Tribunal，門檻照〈🎯 兩層品質門檻〉；不得只因文章貼近或遠離來源而扣分，真正的品質、claim closure、歸因與可查證性照常嚴格評審
5. 過分數之後才翻 **en 版**
6. 照〈PENDING ticket pattern〉配號，再 validate、build、發布

### 新增原創文章 (SD)

1. Outline → 人類核准
2. 寫 **zh-tw 版** + MoguNote；ShroomDogNote 只放 ShroomDog 本人給的話，agent 不代寫
3. 用 `scripts/tribunal.sh` 跑 Tribunal，跑法見 [`docs/tribunal-runbook.md`](docs/tribunal-runbook.md)，門檻照〈🎯 兩層品質門檻〉
4. 過分數後才翻 **en 版**
5. 照〈PENDING ticket pattern〉配號，再 validate、build、發布

### 新增入門教學（Lv）

Lv 是原創入門教學，系列身份與兩種 mode 以 [`editorial-charter` spec](openspec/specs/editorial-charter/spec.md) 為準。Lv 的正文不走 gp-pipeline 的寫作步驟；pipeline 哪些步驟會擋 Lv、哪些還能用，見 [`tools/gp-pipeline/SKILL.md`](tools/gp-pipeline/SKILL.md)〈Lv 與 GP 只用非寫作步驟〉。

1. 依 `editorial-charter` 決定是 `Lv-original` 還是 `Lv-guided-reading`；`Lv-guided-reading` 依 charter 規定，開頭一定要 cite 來源
2. 有來源就先抓完整原文；不論有沒有來源，都要做 overlap evaluation 與 dedup（`gp-pipeline fetch`、`eval`、`dedup --series Lv` 都能用）
3. 先讀兩三篇近期的 Lv 當範本，對照骨架、元件與節奏，例如 `lv-18-20261011-livingdevops-kubernetes.mdx`（guided-reading）、`levelup-20260608-12-llm-internals.mdx`（guided-reading）、`levelup-20260701-core-dump-anatomy.mdx`（original）
4. 動筆前先寫設計稿：分幾層、每層回答什麼問題、哪個比喻貫穿全篇、每層考什麼、魔王關怎麼把前面串起來，可以對照下面的〈Lv 常見骨架〉
5. 正文交給固定版本的寫手，不要由當下 session 的模型自己寫。怎麼呼叫寫手，照各 runtime 的 playbook：CCC 看 [`playbooks/CCC-playbook.md`](playbooks/CCC-playbook.md)〈文章寫作 SOP（省 token 版）〉；本機看 [`playbooks/local-agent-playbook.md`](playbooks/local-agent-playbook.md)〈SD 原創文：正文用 Claude 模型，Codex 只編排〉，Lv 也照那套 brief 與寫手流程
6. 跑確定性檢查：`scripts/validate-posts.mjs`、`check-jingjing.mjs`、`check-pronoun-clarity.mjs`（pre-commit 也會再擋一次），有問題先修完再進 Tribunal
7. 用 `scripts/tribunal.sh` 跑 Tribunal，跑法見 [`docs/tribunal-runbook.md`](docs/tribunal-runbook.md)；不要用 `gp-pipeline ralph`
8. 繁中通過後，用 `tools/gp-pipeline/gp-pipeline translate --file <繁中檔名>` 產英文版
9. 照〈編號分配：PENDING ticket pattern（預設流程）〉配號，再 validate、build、發布

#### Lv 常見骨架

近期的 Lv 大多長這樣。這是常見形狀，不是硬性規則：`editorial-charter` 允許 Lv 自由安排結構，既有文章彼此也不完全一致。

- 一層一層往上爬：每一層都是被上一層留下的問題逼出來的，標題寫成 `Floor N` 或「第 N 層」
- 一個比喻扛全篇
- 每層放一個 `LevelUpProgress`，讓讀者知道自己爬到哪
- 通常每層一題 `LevelUpQuiz`；裡面的字只認 `` `程式碼` ``，其他 Markdown 或 HTML 照原樣顯示
- 比喻的關鍵對照放進 `AnalogyBox`；流程或架構用文字講不清楚時，可以加 `Mermaid`
- 最後的魔王關把前面每一層串起來

### gp-pipeline（自動寫作流程）

MP 和 SD 可以用 `tools/gp-pipeline/gp-pipeline run <url> --prefix <MP|SD>` 從抓原文一路跑到發布；各步驟、exit code 和出錯怎麼接手看 [`tools/gp-pipeline/SKILL.md`](tools/gp-pipeline/SKILL.md)。Lv 與 GP 的正文不走 pipeline（見〈新增入門教學（Lv）〉、〈GP 升格（GP）〉）。
