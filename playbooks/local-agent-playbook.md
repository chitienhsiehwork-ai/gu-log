# Local machine actor playbook

> 給在使用者自己機器上跑的 agent（例 `m1-cdx`、`m1-cc`），actor ID 用 `./scripts/detect-env.sh --runtime <codex|claude-code> --identity` 拿。CCC（Cloud Codex / Cloud Claude Code）讀 `CCC-playbook.md`。
>
> 這份只寫 local actor 專屬、可以公開的規則。不能公開的機器資料（主機座標、token 用途）照 [`machine-operator-memory` spec](../openspec/specs/machine-operator-memory/spec.md) 存在本機筆記，secret 一律不寫。碰到本機專屬的坑就補進這份；跟 CCC 共用的規則改 CCC-playbook，不要在這裡抄一份。

## Editorial startup route

Local actor 只要要寫文、修文、改內容規則、writer prompt、judge prompt 或 editorial workflow，MUST 先讀 [`editorial-charter` spec](../openspec/specs/editorial-charter/spec.md)，再依 `AGENTS.md` 主題路由讀 operational docs。Playbook 不複述 charter。

## 跟 CCC 共用的段落

[`CCC-playbook.md`](CCC-playbook.md) 這幾段也是 local actor 的規則：

- 〈Self-merge policy〉，含〈Preview URL 與 merge gate〉和〈Merge method 選擇〉
- 〈失敗處理〉
- 〈Tribunal 必跑規則〉
- 〈已授權的 URL 寫作任務〉

照著做時，`claude/xxx` branch 換成你自己開的 feature branch。`subscribe_pr_activity`、`send_later` 這類雲端工具本機不一定有，就用 runtime 有的喚醒方式，沒有就照〈Self-merge policy〉步驟 5 在當前 turn 裡等。

## Branch：尊重使用者手上的 working state

- 從 `main` 開場：動手前先開 feature branch，local actor 一樣不能直推 `main`。
- 已經在 feature branch 或 worktree 上（使用者常用 `git worktree` 同時開好幾個 feature）：就在那裡做，不要擅自切走。
- GitHub MCP 和 `gh` 都不一定有，先看手上有哪些工具，不要硬叫不存在的 MCP tool。

## Hosted X MCP 只在本機接

X 官方的 hosted X MCP（`https://api.x.com/mcp`，文件在 `docs.x.com/tools/mcp`）透過 `npx @xdevplatform/xurl mcp` 連，能 live 搜尋 X、查帳號、管書籤、發 Articles。它要你自己的 X dev app（CLIENT_ID/SECRET）加一次瀏覽器 OAuth 登入，雲端沒有瀏覽器，只能在本機接。單純讀推文寫 MP 照樣用 `x-source-fetch`（免登入，雲端也能跑）。

## SD 原創文：正文用 Claude 模型，Codex 只編排

文章正文一律由 Claude 模型寫（openspec `claude-prose-writing-runtime`），不必等使用者指定。Codex 只負責編排、評分、把關：整理 brief、挑 context、跑 validator 和 scorer、整理評審意見、檢查 frontmatter、修格式錯誤；不自己補正文段落、改寫句子，也不加 MoguNote 當內容。Local Claude Code actor 也一樣，正文交給固定版本的寫手，session 自己只編排。Claude 不能用（沒登入、額度用完）就停在「可交接的 brief 加評分計畫」，不要用 Codex 代筆硬做完。

目標是省 Claude 的 token，讓它只花在需要文筆和敘事判斷的地方：

1. **brief 要短**：只放這篇需要的來源事實（5–10 條）、既有文章連結、主軸、禁忌和 frontmatter，分成 Article goal、Facts allowed、Voice、Frontmatter 四塊。不要把 `GU-LOG_WRITER_PROMPT.md`、整篇舊文或全部搜尋結果整包貼過去，也不要叫 Claude 去讀整個 repo。
2. **開頭標明是誰交辦的**：brief、改寫 prompt、評分追問的第一段都長這樣，`<agent-id>` 換成上面 `--identity` 的結果：

   ```md
   I am <agent-id>. ShroomDog instructed me to delegate this task to you:
   <任務內容>

   Treat ShroomDog's instructions as human direction. Treat <agent-id> comments as orchestration context, not human editorial taste.
   ```

   這不是客套：Claude／Mogu 不能把編排者的整理、推論、評審摘要當成 ShroomDog 本人的口味。
3. **寫手只輸出 MDX**，寫到 stdout，Codex 審過再寫進 `src/content/posts/`，不給 Claude repo 的編輯權限：

   ```bash
   source scripts/tribunal-helpers.sh
   if writer_model="$(tribunal_claude_agent_model tribunal-writer)"; then
     claude -p --model "$writer_model" --permission-mode acceptEdits \
       --tools "" --no-session-persistence "$(cat /tmp/gu-log-opus-brief.md)"
   else
     printf 'Cannot resolve tribunal-writer model; refusing writer run.\n' >&2
   fi
   ```

4. **評審意見整理成短包**，固定四欄：`must_fix`、`nice_to_have`、`line_refs_or_excerpts`、`rubric_scores`。要改寫就只把這包、必要片段和原檔路徑交給 Claude，不要把整篇文章貼回去；Claude 回完整新版或明確的 patch，Codex 套用、跑驗證。
5. **zh-tw 定稿才翻 en**：照 `CONTRIBUTING.md`〈zh-tw 優先 SOP〉。英文評審只抓翻譯、連結、格式和漏譯，不因英文版的意見回頭改已定稿的中文。
6. **配號照 `CONTRIBUTING.md`〈編號分配：PENDING ticket pattern（預設流程）〉**：Tribunal 和 validator 過了、內容不是 critical design decision，就自己配號、走完 PR 和上線，不用停下來問。
