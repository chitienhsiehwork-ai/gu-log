## Why

`CodexLearningMap` 是 SP-213（Codex 學習教練）專用的視覺元件。SP-213 在 #1114 跟著整篇翻譯一起下架成墓碑頁，現在全站沒有任何文章用它。`post-markdown-representation` 卻還要求 exporter 為它保留 adapter，所以元件、adapter、測試三份程式碼都在替一篇已經不存在的文章服務。

## What Changes

- 刪除 `src/components/CodexLearningMap.astro`。
- `scripts/lib/post-markdown-exporter.mjs` 刪掉 `CodexLearningMap` 的元件對照、prop 契約與 `projectLearningMap` adapter；之後若有文章再用這個名字，exporter 會照「未知元件封閉失敗」規則直接報錯。
- `tests/post-markdown-exporter.test.mjs` 刪掉對應的 fixture 與斷言。

## Capabilities

### Modified Capabilities

- `post-markdown-representation`：〈Markdown SHALL 忠實保留文章的閱讀語意〉的元件清單拿掉 `CodexLearningMap`。

## Impact

- 讀者看到的頁面不變：沒有文章用這個元件，build 出來的 HTML 前後一致（除了資產檔名 hash）。
- 每篇文章的 `.md` 表示不變：exporter 的完整性檢查本來就只會遇到 corpus 裡實際出現的元件。
