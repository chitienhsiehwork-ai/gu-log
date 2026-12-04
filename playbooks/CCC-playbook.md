# CCC Playbook

> **CCC** = **Cloud Claude Code** — Claude Code 網頁版，在 Anthropic 的 sandbox 跑，每次被叫醒都在 harness 自動建的 `claude/xxx` branch 上。
>
> 這份 playbook 放 CCC 專屬步驟，也放 local actor 共用的通則。Local machine actor（例如 `m1-cdx` / `m1-cc`）先讀 `local-agent-playbook.md`，那份會列出要回來讀這裡哪幾段。通用的 commit、PR、品質 gate 規則在 `AGENTS.md`，順手修 friction 的範圍在 `docs/agent-discipline.md`，這裡不重複。

## 精神

Branch 和 sandbox 都是拋棄式的：快速做、快速合、壞了快速修。

## Editorial startup route

CCC 只要要寫文、修文、改內容規則、writer prompt、judge prompt 或 editorial workflow，MUST 先讀 [`editorial-charter` spec](../openspec/specs/editorial-charter/spec.md)，再依 `AGENTS.md` 主題路由讀 operational docs。Playbook 不複述 charter。

## 開場

SessionStart hook（`.claude/hooks/session-start.sh`）已經跑過身分偵測、補完 shallow clone，也跑了 `scripts/ccc-smoke-test.sh --fix`。看它印出的結果，有 ✗ 就照訊息修，然後照 task 做事。

**每個新 sandbox 都會重踩的環境問題，收進 SessionStart hook**（`.claude/hooks/session-start.sh` → `scripts/ccc-smoke-test.sh --fix`），在同一個 PR 修掉，不要只在這個 session 手動補一次。開工前就需要的（deps、git hooks）同步補；慢又不是馬上要的（例如 Playwright 的 chromium）丟背景補，smoke test 只回報狀態、不擋開場。只發生在這個 task 的一次性問題當場修就好。

Resume 過的 session 可能讓 commit 變 Unverified：stop hook 回報時，照它給的 email 設定和 `git commit --amend --no-edit --reset-author` 修，`user.name` 維持 model 名。

## Self-merge policy

**預設就是過了 gate 直接 merge，不要為了確認而問使用者。** 互動式 CCC PR 要同時滿足：CI 全綠、GitHub Codex auto-review 這道 gate 過了、改動合理且安全、不是 critical design decision。條件成立就自己 merge，branch 由 GitHub 自動刪。

唯一該停下來問的是 critical design decision：會改變產品方向、架構、對外承諾或作者個人品牌調性的東西（例：要不要砍掉一個系列、要不要改網站結構、要不要公開某個敏感立場）。內容文章過了 Tribunal 通常算安全；revert 很便宜，auto-merge 加 atomic commit 就是為了上線快、回退也快。

1. `git push -u origin claude/xxx`
2. 開 PR 到 `main`（GitHub MCP 或 `gh api`）。
3. **PR 開完立刻 `subscribe_pr_activity`（claude-code-remote MCP）訂閱這條 PR**，跟開 PR 在同一輪做完。webhook 不送 CI success 和 merge 事件，所以光訂閱不夠，見步驟 8。
4. **先轉 ready，暫不掛 auto-merge**：非 OpenSpec PR 若被開成 draft，立刻轉 ready，讓 Codex auto-review 啟動。採用 OpenSpec 的變更照 `.agents/openspec-sdlc.md` 維持 draft，完成 preview 確認與 archive 後才轉 ready。
5. **讀完 auto-review 才把 merge 交給 GitHub**：
   - 每次把球交給 auto-review（轉 ready，或 push 修正）的同一輪，記下交球時間，用 `send_later` 或 runtime 等價的喚醒排 15 分鐘後重查；不能假設 session 會一直醒著。
   - review 回來就讀最新的 review threads，逐條判斷：成立就修、push，從新 commit 重新計時；誤報就留下理由。沒有未處理的 thread 才掛 auto-merge。
   - 醒來時還沒有這一輪的 review，就記下查詢結果，排到交球後 25 分鐘再查；屆時仍沒有，記下交球時間和兩次查詢結果，視為這一輪 auto-review 不可用，直接掛 auto-merge，不要無限等。
   - runtime 沒有喚醒機制時，就在當前 turn 裡等、重查到 gate 過了或 25 分鐘到，不要留下沒人會回來看的 ready PR。
6. head branch 由 GitHub 在 merge 後自動刪，CCC 不用處理；sandbox 的 git proxy 不允許刪 ref，`git push origin --delete` 只會拿到 403。
7. 有 preview 就在 chat 給 preview URL 和簡短摘要，safe、非 critical 的不等回覆。內容任務的 production URL 可以從檔名推出來（`/posts/<slug>/`，英文版 `/en/posts/en-<slug>/`），所以掛好 auto-merge 的同一輪就先給預定網址、講明 CI 綠了會自動上線；之後醒著時再補 smoke test 結果（HTTP 200 + 標題）。每一輪都要以可驗收的東西收尾：preview 或 production URL、拿不到 preview 時的驗證證據、URL intake 的交付物，或一個 critical 問題。
8. **盯到 merged 或 closed 才算收尾，中途不把球丟回使用者。** `send_later` 可用時，排約 1 小時後的自我檢查，醒來重查 CI、review threads、能不能 merge、PR 狀態：有事就處理，沒事就安靜地再排一次，不要為了「沒事」去吵使用者或在 PR 留言。`send_later` 不可用時，每次相關事件醒來就順手重查。

### Preview URL 與 merge gate

Preview 是在 chat 交付的收據，不是預設要等的批准。safe、非 critical 的變更過了 auto-review 就照常掛 auto-merge。**reader-facing 的視覺或 UX 改動，如果可能動到品牌調性或產品方向，給 preview URL 加一個具體問題，得到答覆前先不掛 auto-merge**；明確的 critical design decision 則在 chat 先問、不先 merge。拿不到 preview 就說明原因，給最接近實際體驗的證據，不能假裝驗證過。

### Merge method 選擇

預設 `merge`，保留每個 atomic commit，之後才能單獨 `git revert`。沒動到文章、branch 上又有 `wip`、`fix lint` 這類沒有 revert 價值的 commit，才用 `squash`。

**PR 動到 `src/content/posts/` 一律不准 `squash`**：`src/data/post-versions.json` 依「碰過這篇文章的非 merge commit 數」算版本，PR 分支上算出的數字 squash 後在 main 上會對不上，main CI 的 `post-version-manifest` 測試就會紅。掛 auto-merge 或手動合都要明確指定 `merge`，不要靠 repo 預設值。

## 失敗處理

Vercel build、Tribunal、validate-posts 或 CI 沒過：

1. 先用新 commit 往前修
2. 一次不過就想清楚再試第二次
3. 還不過就 spawn subagent 幫忙（最多 3 次）
4. 全部失敗就 `git revert`，跟使用者回報發生什麼事

## Tribunal 必跑規則（任何新增或改寫文章的 PR）

**PR 動到 `src/content/posts/*.mdx`（新增 MP、SD、Lv，或實質改寫既有文章）→ 四位評審必跑，結果寫進 frontmatter，沒跑完不開 PR。** 沒過 PASS（sub-8）不擋 merge，floor 沒過就不能 merge（門檻見 `CONTRIBUTING.md`〈🎯 兩層品質門檻〉）。下架（改成 `status: taken-down`，一律走 `scripts/take-down-posts.mjs`）不算改寫，不跑 Tribunal。

**首選**：`bash scripts/tribunal.sh <file>`，或 `gp-pipeline ralph`（Lv 不能用 ralph），跑完四審並寫入分數。這兩支和 `gp-pipeline run` 的寫手預設關閉，要讓它改寫就帶 `GP_WRITER_MODE=claude`（見 [`docs/tribunal-runbook.md`](../docs/tribunal-runbook.md)〈手動跑（CCC／Mac）的寫手開關〉）。CCC 可以原生跑。

**沙箱 fallback**（只有上面 shell 或 pipeline 路真的壞了才用，例如 quota 用盡、CLI 版本回歸）：照 `.claude/agents/` 的四個 role 平行跑，每個 agent 寫 JSON 到 `/tmp/tribunal-<ticketId>-<judge>.json`，schema 照各 agent 檔。用哪個 model 看各自的 `model:` frontmatter，這裡不寫版本號：

- `vibe-opus-scorer.md`（版本固定，用 `claude -p`，見下面〈固定 model 版本〉）
- `fact-checker.md`、`librarian.md`、`fresh-eyes.md`（不固定版本，用 `Agent` tool）

不是每個 CCC harness 都把 `.claude/agents/` 註冊成 `Agent` tool 的 `subagent_type`；遇到 `Agent type '...' not found`，就 spawn `general-purpose`，叫它讀 `.claude/agents/<judge>.md` 並完全照做。它會沿用 parent model，所以 `scores.*.model` 要記實際的 model。`scripts/tribunal-helpers.sh` 偵測到沒有 CLI provider 時也會印出 fallback 指令。

**沒過 PASS 怎麼辦**（GP 除外，GP 只評分不改寫）：有 quota 就跑 `GP_WRITER_MODE=claude bash scripts/tribunal.sh <file>`，輪數由 script 控制。還是不到 8 分也不要 revert：floor 過了就誠實帶「精修中」badge 上線，排進背景 Tribunal 繼續拉。

**分數要真的在**：開 PR 前四位評審都要跑完，分數用 `scripts/frontmatter-scores.mjs write <file> <judge> <score_json>` 寫進 frontmatter（schema 見 `src/content.config.ts`），PR body 附上四位的分數和 verdict。「背景跑中再補」「先 merge 再補分數」「只跑 vibe」都不算跑過。pre-commit 會擋沒有分數的新 zh-tw 文章，所以把 PENDING 換成真號之前，分數就要先進 frontmatter。

## 已授權的 URL 寫作任務

算不算 intake 照 `AGENTS.md`〈URL intake〉。使用者明確要寫或發布，或 intake 後叫 agent 繼續，才照 [`tools/gp-pipeline/SKILL.md`](../tools/gp-pipeline/SKILL.md) 跑；CCC 能直接跑完整的 `gp-pipeline run <url> --prefix <系列>`。系列依 `editorial-charter` 選，有來源預設 MP；GP 照 `CONTRIBUTING.md`〈GP 升格（GP）〉，Lv 照〈新增入門教學（Lv）〉。pipeline 的 eval 是第二道寫作 gate，不能拿來取代 intake，也不能把它的結論當成使用者的寫作授權。

## 文章寫作 SOP（省 token 版）

### 文章 prose 委派給固定版本的 role，不在 CCC session 自己寫、自己評

CCC session 的 model 會變，但 gu-log 的寫手和 Vibe 評審固定在同一代 Opus，讓「寫」和「評」用同一套品味。所以只要產出或評分 reader-facing 的文章 prose（SD、GP、MP、Lv，含手寫對照文）：

- **寫、改寫** → 用 `tribunal-writer` 的 role prompt 和規則（GP 除外，GP 只照 ShroomDog 的指示改）。
- **Vibe 評分** → 用 `vibe-opus-scorer` 的 role prompt 和規則。
- 兩者都用 `claude -p --model <frontmatter 的完整 id>` 啟動，見下面〈固定 model 版本〉。Tribunal 用 Codex 跑 Vibe 時，model 照 openspec `codex-tribunal-runtime`。

frontmatter 編輯、validate-posts、晶晶體修正、搬檔、commit、開 PR、盯 CI 這些機械工作，CCC session 自己做就好；`pipeline[]` 記一個 `Orchestrated` role。

**先寫好 zh-tw，過了 Tribunal 才翻 en**，不要兩版同時寫、同時改：每輪修改都要改兩份，token 直接翻倍。各系列步驟照 [`CONTRIBUTING.md`](../CONTRIBUTING.md)〈Workflow〉，寫作順序照〈zh-tw 優先 SOP〉，配號照〈編號分配：PENDING ticket pattern（預設流程）〉。

晶晶體、代名詞、frontmatter 這類固定規則，跑 script（`check-jingjing.mjs`、`check-pronoun-clarity.mjs`、`validate-posts.mjs`）或 grep，不要 Read 整篇文章用人眼挑。

### 固定 model 版本

model 路由的 SSOT：評審看 openspec `codex-tribunal-runtime`，寫作範圍看 openspec `claude-prose-writing-runtime`，寫手版本看 `tools/gp-pipeline/internal/llm/claude.go` 的 `ClaudeOpusPinned`（和 `tribunal-writer` frontmatter 同一代，測試會擋兩邊不一致），各 role 看 `.claude/agents/*.md` 的 `model:`（版本由站長簽核，改之前先讀 frontmatter 上方的 `# PINNED:` 註解）。這裡只講做法，不抄版本號。

- 寫手、改寫、Vibe 評審固定版本：`Agent` tool 的 `model` 只有 alias，固定不了版本，一定要用 `claude -p --model <完整 id>`。使用者指定 model 版本的任何任務也一樣。
- Fact Checker、Librarian、Fresh Eyes 刻意跟最新版：只有在沙箱 fallback 時才用 `Agent` tool 直接跑。

```bash
# 先從 agent frontmatter 讀完整 id，讀不到就停
source scripts/tribunal-helpers.sh
if PINNED_MODEL_ID="$(tribunal_claude_agent_model tribunal-writer)"; then
  claude -p --model "$PINNED_MODEL_ID" --allowed-tools "Read,Grep,Glob,Bash,Write,Edit" < /tmp/prompt.txt
else
  printf 'Cannot resolve tribunal-writer model; refusing fallback.\n' >&2
fi
```

prompt 走 stdin，輸出用 `<<<MDX_START>>>…<<<MDX_END>>>` 包住再 `awk` 抽出來。手動跑 `claude -p` 繞過了 pipeline 自動回填 model 的那層，`translatedBy.model`、`pipeline[].role.model`、`scores.*.model` 要在同一筆修改裡手動填實際的 model；記錯 model 等於砸 gu-log「來源攤在陽光下」的招牌。

## Stream idle timeout

長的 Write／Edit 可能撞到 stream idle timeout（2026-04 在 CCC 觀察到）。撞到一次，或使用者回報 error、retry、resume，而上一步是 Write／Edit，就改成分段寫：每段寫到 `/tmp/<slug>/NN-*.mdx`，全部寫完再 `cat` 成最終檔，之後的小修直接 Edit。預計 150 行以上的稿子一開始就分段。
