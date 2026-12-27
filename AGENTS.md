# gu-log

目前沒有活躍使用者（2026-12-28 確認）。

> AI/Tech 翻譯 + 原創 blog。這句只是產品摘要；正式編輯北極星、讀者、成功標準與系列身份以 [`editorial-charter` spec](openspec/specs/editorial-charter/spec.md) 為 SSOT。
> Live: https://gu-log.vercel.app/

> **這份是 Tier-0：所有 agent（Codex、Claude Code、Mogu…）開場都會讀的硬規則加路由表。** 細節規則住在 Tier-1 playbook（按身份）和 Tier-2 文件（按主題，見下方路由表）；Claude Code 專屬的工具細節在 `CLAUDE.md`。**改規則只改那份 SSOT，不要在這裡或 task prompt 再抄一份。**

## 🪪 開場第一件事：先確認自己是誰，再讀對應 playbook（Tier 1）

開場沒看到 SessionStart hook 注入的 `env: agent_id=...`，就自己跑 `./scripts/detect-env.sh --runtime <codex|claude-code>`，照輸出讀對應的 playbook：本機的 local machine actor（例 `m1-cdx`／`m1-cc`）讀 [`playbooks/local-agent-playbook.md`](playbooks/local-agent-playbook.md)，雲端的 CCC（Cloud Codex／Cloud Claude Code）讀 [`playbooks/CCC-playbook.md`](playbooks/CCC-playbook.md)。兩邊的權限上限、merge 規則、失敗處理都不一樣，沒確認身份就動手等於用錯 SOP。

共通底線：

- 一個 commit 一件事。`git config user.name` 設成正在跑的 model 名（例 `Claude Fable 5`、`Codex GPT-5.5`）：commit 署名看 git author，訊息尾端的 Co-Authored-By 會被折成通用名，不能拿來代替。
- 品質 gate（`pre-commit`、`pre-push`、`validate-posts.mjs`、tribunal）一個都不能關；prod 或 main CI 壞了立刻修，不分 scope。
- feature branch 做完，agent 自己開 PR、盯 CI，不留給使用者（Claude 的工具見 `CLAUDE.md`，Codex 用 `gh`）。
- **內容任務做到 production URL 才算完成**：merge、部署、smoke test 過，回報可點的網址；只有關鍵內容或產品方向的決定才停下來問。下方〈URL intake〉是例外。

## 🗣️ 回覆語言：一律繁體中文（zh-tw）

**跟 user 對話一律台灣繁中，不管 user 用什麼語言（英文 / 簡中 / 日文 / 混雜）、就算只回「ok」也一樣**；發現自己跑成英文或簡中就立刻切回。台灣用語（軟體不是软件、程式不是程序）。**英文只留台灣工程師平常講話就會夾的**（identifier / 路徑 / 指令 / config key / model ID / UI label / 專有名詞，還有 user / prompt / commit 這種工程慣用詞）——其餘有現成中文講法的就用中文，別中英夾雜硬湊（晶晶體）：要講「拿一個換一個」，不要講「這手是 objective trade」。句子要像台灣人在講話，不要翻譯腔、不要生硬倒裝，代名詞誰是誰要講清楚。不確定中文怎麼講就先想清楚再寫，別先丟英文佔位。語氣跟 `GU-LOG_WRITER_PROMPT.md` 一致：直接、有梗、不官腔。

例外：commit / PR 文字照 repo 慣例（多數繁中）；code comment / 變數名 / 翻譯輸出照該檔案或任務指定語言（GP/MP 的 en 版當然英文）。

> repo 內所有 `.md` prose 也預設寫繁中（含 OpenSpec / design docs / tasks / runbook）。完整規則見 `CONTRIBUTING.md`〈📝 Markdown 文件語言：預設繁中〉。

## 🚫 絕對不准 `--no-verify`

永不准 `--no-verify` / `--no-gpg-sign`（或任何繞過 pre-commit / pre-push hook 的旗標）。**hook 失敗 = 修 code，或修 hook 本身**（hook 邏輯 / 環境壞了就修它，當成這個 PR 的一個 commit），不是跳過。唯一例外：user 逐次明確授權。

## 🧭 SSOT 紀律（摘要 — 全文見 `docs/agent-discipline.md`）

**每個事實只有一個家（SSOT）。動到有 SSOT 的東西時，預設責任是「維持單一真相來源」——不複製事實、發現 drift 當場收斂。** 權威端 = code（含 frontmatter、常數、config、Zod schema）或 openspec spec，**不是散文文件**；playbook / README / 這份 AGENTS.md / 註解 / task prompt 都是 derived view，對不上時散文服從 code/openspec。能判斷哪邊對就自己收 + 回報帶一句，只有「難判斷又是重要決定」才在 chat 用具體問題問（見〈Human interface〉）。完整四條操作規則、收斂自主姿態、為什麼用 prompt 而非只靠 lint → 見 [`docs/agent-discipline.md`](docs/agent-discipline.md)。

## 🛠️ 順手修 friction + 完全自主（摘要 — 全文見 `docs/agent-discipline.md`）

個人副業 repo，**velocity > stability**。任務過程撞到的所有 friction（環境、hook、lint、驗證器、frontmatter、過時文件）**通通是當前 agent 的責任，當場用 atomic commit 修掉，放進同一個 PR**——不甩給下一個 session、不回頭問 user「要不要順便修」。**最高原則：每個 agent 完全自主，過了 merge gate（CI 綠 + auto-review，見 runtime playbook）+ 改動 safe + 非 critical → 直接 merge，不為了確認而問。** 完整反例、例外（何時可拆 PR）、atomic commit 紀律 → 見 [`docs/agent-discipline.md`](docs/agent-discipline.md)。

## 🔀 Branch 與 PR

- 任務意圖只看對話內容。branch 名常是沒有 gu-log 上下文的 LLM 自動取的，只當代號，不要拿來推斷使用者想做什麼。
- 預設走 feature branch + PR：拉 branch → commit → push、開 PR → 盯 CI → 過了 merge gate 自己合，不等人。PR 讓 Vercel preview 在 merge 前先跑，revert 也不會牽連其他 commit。merge gate 和細節看 runtime playbook；Tribunal 和自動化 pipeline 一樣走 branch + PR。
- main 有 branch protection，直推一律被拒；緊急修復也走 branch + PR + auto-merge，CI 綠了就自動合。
- 依 OpenSpec 運作的無人值守自動化流程走自己的 spec 與 guard，不套用互動式 PR 等 auto-review 的流程。
- PR 不必為了讓人逐行看而刻意切小；OpenSpec、測試、證據清楚、好 revert 比較重要。

## 💬 Human interface：chat + preview URL + production URL

使用者透過 chat 維護 gu-log，只看 chat 和部署出來的網址。OpenSpec、PR diff、CI log、runbook 由 agent 自己讀、自己維護，不能變成使用者的作業。要使用者決定時，在 chat 講清楚使用者看得到的變化、重要取捨、風險和真正要選的問題。

做完自己驗證：有 preview 就在 chat 給 preview URL（safe、非 critical 的變更不用等批准），上線後給 production URL 和 smoke test 結果。拿不到 preview 就說明原因，給最接近實際體驗的證據，不能假裝驗證過。完整 OpenSpec 流程見 [`.agents/openspec-sdlc.md`](.agents/openspec-sdlc.md)。

## 🧭 主題路由表（要做某件事 → 先讀這份）

| 要做的事 | 先讀哪份文件 |
|---|---|
| **任何內容 / editorial work**（寫文、修文、內容規則、writer prompt、judge prompt、editorial workflow） | [`openspec/specs/editorial-charter/spec.md`](openspec/specs/editorial-charter/spec.md)（編輯北極星與邊界 SSOT；先讀，再依下列主題續讀） |
| **寫 / 翻譯文章（MP/SD/Lv）、GP 升格、ticketId SOP、防重複、frontmatter schema、source evaluation、事實查核** | [`CONTRIBUTING.md`](CONTRIBUTING.md)（內容規則 SSOT） |
| **寫作風格（PTT 說故事風、Mogu 吐槽語氣、persona、術語處理、來源誠實性、GP／MP 編輯邊界、Sentence Signal、Style Guide）** | [`GU-LOG_WRITER_PROMPT.md`](GU-LOG_WRITER_PROMPT.md)（寫作風格 SSOT） |
| **品質門檻（兩層 floor/PASS gate）** | [`CONTRIBUTING.md`](CONTRIBUTING.md)〈🎯 兩層品質門檻〉 |
| **Tribunal（四位評審；新文章或實質改寫都要跑，下架文章除外；跑法、daemon、worker worktree）** | [`docs/tribunal-runbook.md`](docs/tribunal-runbook.md) |
| **來源寫作 pipeline（MP／SD；`gp-pipeline` 用法、subcommand、exit code）** | [`tools/gp-pipeline/SKILL.md`](tools/gp-pipeline/SKILL.md)；Lv 不走 pipeline 寫作，看 [`CONTRIBUTING.md`](CONTRIBUTING.md)〈新增入門教學（Lv）〉；GP 見 openspec `gp-signature-picks` |
| **Draft 來源 / Obsidian import** | [`OBSIDIAN_SETUP.md`](OBSIDIAN_SETUP.md) |
| **Dev / Build（tech stack、architecture、指令）** | [`docs/dev-reference.md`](docs/dev-reference.md) |
| **用 openspec 做事（跑 `/opsx:propose`、動到有 spec delta 的 change）** | [`.agents/openspec-sdlc.md`](.agents/openspec-sdlc.md)（端到端流程 SSOT：九階段 / 三角色 / chat-first 決策介面 / archive gate）— MUST 動手前先讀 |
| **agent 跨領域行為規則（SSOT 紀律、寫 prompt 的耐久原則、順手修 friction 全文）** | [`docs/agent-discipline.md`](docs/agent-discipline.md) |
| **動手建機制前先審「該不該做」（對抗式 reviewer subagent、何時跑、不做就記成決策）** | [`docs/value-review-runbook.md`](docs/value-review-runbook.md) |
| **ShroomDog 修稿回饋 corpus** | [`docs/shroomdog-editorial-feedback.md`](docs/shroomdog-editorial-feedback.md) |

### 🔗 URL intake：先翻譯與評估，等 user 再叫才動手

**User 只丟 URL、沒有附任何動作指示，或只問這份 source 是否值得收進 gu-log 時，才走 URL intake，不得直接開始寫文章或跑 pipeline。** User 若已明確要求摘要、解釋、查核、code review、除錯或其他非寫作任務，直接照該任務執行，不得改成交付 intake。第一輪只在 chat 交付兩樣東西：

1. 抓取完整 source 後的忠實繁中翻譯；若來源無法完整取得，明確說明缺口，不得拿 preview 摘要假裝全文。
2. 一段短評，直接判斷這份 source 是否值得收進 gu-log，並交代核心理由。建議的系列一律是 MP（或依 `editorial-charter` 分流成 SD、Lv），不把 GP 當選項（見 openspec `gp-signature-picks`）。

交付後停下，等使用者說繼續。在那之前只抓 source、在 chat 回覆：不留下任何持久副作用（repo 檔案、ticket、branch／PR、部署、backlog 都不行），也不預先開始寫作或評審；抓下來的檔案放 repo 外暫存，回覆前刪掉。使用者一開始就附上「寫成 MP」「發布」這類明確指示時，直接照指示和 [`tools/gp-pipeline/SKILL.md`](tools/gp-pipeline/SKILL.md) 走，不必先停在 intake。
