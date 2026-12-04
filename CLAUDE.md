@AGENTS.md

## Claude Code 專屬

- **開 PR、追 CI、merge**：有 GitHub MCP 就用，沒有就用 `gh` 或 `gh api`；Vercel preview URL 從 PR 的 status 或 Vercel 留言拿。self-merge、收尾、preview URL 的流程見 [`playbooks/CCC-playbook.md`](playbooks/CCC-playbook.md)。
- **Tribunal 評審一律跑 `bash scripts/tribunal.sh`**：model 路由、provenance、四位評審都在 script 裡。script 或 provider 真的壞了，才照 CCC-playbook〈沙箱 fallback〉手動跑，不要自己用 `Agent` tool 猜 model。
- **dotfiles 鏡像 skill**：`.claude/skills/` 裡有同名 `.upstream` 檔的 skill（含 `level-up` 的學習紀錄）是 dotfiles 的鏡像。要改就改 `ChiTienHsieh/dotfiles` 的 `skills/shared/<name>/`（雲端 session 沒掛就用 `add_repo` 掛上），再跑 `bash scripts/sync-dotfiles-skills.sh`；直接改鏡像會被 CI 擋。建立或修改其他 skill 用內建的 `anthropic-skills:skill-creator`。
- **動手建機制前先審該不該做**：要新增 openspec capability、機制或非小型 refactor 前，照 [`docs/value-review-runbook.md`](docs/value-review-runbook.md) 用 `Agent` tool 開 2–4 個沒有上下文、預設懷疑的 reviewer，能講出「別做」才算數。最好的 code 常常是不寫 code、做一個好決定。
- **架構拿不準**：先 spawn `Plan` subagent 規劃再動手。
