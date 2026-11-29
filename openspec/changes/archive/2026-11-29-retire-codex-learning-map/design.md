## Context

SP-213 的 zh-tw／en 兩篇在 #1114 改成墓碑頁，`status: taken-down` 的文章不輸出原本的元件內容。`rg CodexLearningMap src/content` 沒有結果，元件只剩 exporter adapter 與它的測試在引用。

## Goals / Non-Goals

**Goals:**

- 刪掉沒有文章使用的元件與只為它存在的 exporter 程式碼。

**Non-Goals:**

- 不動其他元件的 adapter，也不改 exporter 對未知元件封閉失敗的行為。

## Decisions

- **adapter 跟元件一起刪，不留著備用。** exporter 對未知元件本來就封閉失敗；日後若有新文章想用類似的學習地圖，build 會直接報錯，屆時再開 change 決定要復活這個元件還是做新的。

## Risks / Trade-offs

- [下架的 SP-213 日後恢復上架] → 依 `post-takedown`，恢復要重新寫稿並重跑 Tribunal；元件與 adapter 在 git 歷史裡，可以一起帶回來。
