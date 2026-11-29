## 1. 刪元件

- [x] 1.1 刪 `src/components/CodexLearningMap.astro`
- [x] 1.2 `scripts/lib/post-markdown-exporter.mjs` 刪掉元件對照、prop 契約與 `projectLearningMap`
- [x] 1.3 `tests/post-markdown-exporter.test.mjs` 刪掉對應 fixture 與斷言

## 2. 驗證

- [x] 2.1 `pnpm run build` 前後的 HTML 除了資產 hash 完全一致
- [x] 2.2 exporter 測試與 `.md` completeness gate 全綠
- [x] 2.3 依 `.agents/openspec-sdlc.md` 跑實作審查（review thread 與 GitHub Codex auto-review）並 archive、sync main specs
