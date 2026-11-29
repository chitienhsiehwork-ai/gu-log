# 屬性測試（property-based tests）

這個資料夾把「修過的 bug」改寫成屬性測試：不是再補一個寫死的例子，而是寫下那個 bug 違反的**規則**，讓 [fast-check](https://fast-check.dev/) 隨機產生大量輸入去撞。撞到反例時，fast-check 會自動把輸入縮到最小（shrink），印出最短的反例和重現用的 seed。

由來：Lauren Tan（@poteto）的「帶點妄想的 prompt」之一——「把我們修過的每一個 bug 都寫成屬性測試」。這批是那個實驗的成品，ShroomDog 審過才決定要不要合。

不是從修過的 bug 來的程式碼不變量（normalizeUrl、系列導覽、tag 分組、錨點）在 `tests/invariant-properties.test.ts`，用固定 seed 的小工具 `tests/helpers/property.ts`，同一批實驗的另一條。

## 怎麼跑

```bash
pnpm exec vitest run tests/properties/            # 預設次數，跟一般單元測試一起跑
FC_NUM_RUNS=5000 pnpm exec vitest run tests/properties/   # 想多撞幾次時加大
```

每個檔的預設次數都壓在一秒內跑完。失敗訊息會印出 `seed` 和 `path`，把它們放進該測試的 `fc.assert(..., { seed, path })` 就能重現同一個反例。

## 怎麼確認測試真的有用

一條屬性測試如果在「修 bug 之前的程式碼」上也會過，它就沒有守住那個 bug。下表「舊版會失敗」一欄的意思：把那個 commit 之前的程式碼放回來（`git show <commit>^:<檔案>`，或照 commit 說明把那一行改回去），這條測試確實會失敗、而且印出的反例就是那個 bug。

產生器的品質決定測試抓不抓得到。例：glossary 那組一開始在 54da49d4 之前的舊版上照樣會過，因為隨機文章裡的 reference 圖片（`![Kubernetes 架構圖][img]`）沒有對應的定義行，根本不會被解析成圖片。讓一半樣本在文末附上定義之後，fast-check 才撞到那個 bug，而且自動縮成跟 54da49d4 測試一模一樣的反例。

## 覆蓋表

| 修過的 bug（commit） | 測試檔 | 守住的規則 | 舊版會失敗 |
|---|---|---|---|
| c8f09b47 網址內成對括號被截斷 | `links` | 一層成對括號完整保留，連結後面接什麼都在正確位置結束 | 是 |
| c5328c71 沒加引號的 sourceUrl 沒被檢查 | `links` | 引號有無、哪種引號，抓到的 sourceUrl 都一樣 | 是 |
| 54c73299 href 的 `&#x26;` 沒還原 | `links` | 字元參照怎麼寫，還原出來的路徑都跟原本一樣 | 是 |
| dd573561 regex 刪 `<script>` 漏掉 `</script >` | `links` | script 裡的連結一律不算，外面的一個都不漏 | 是 |
| 78013dca 只有目錄的網址算有效 | `links` | 只有目錄、沒有 index.html 的網址一律無效 | 是 |
| 22c1e7c1 dist path traversal 假綠、網域藏在 query 被當站內 | `links` | 繞出 dist 的網址一律無效；別的 origin 一律不算站內 | 是 |
| b6414e3d、7fdc10ad、24cfad21 fixer 挑的位置 proof 不認 | `glossary-links` | fixer 改出來的稿 proof 一定認；跑第二次不再改 | 是（b6414e3d、7fdc10ad） |
| 7ef84e5a、54da49d4、1c0c488f、56585682、5b3d87ee 連結插到 code、圖片說明、別的連結裡 | `glossary-links` | fixer 寫的每個連結，用網站 parser 解析後都真的是連結節點 | 是（54da49d4，見下方說明） |
| 9278048d 文章含 U+E000 時 proof 可被偽造 | `glossary-links` | 含 U+E000 時 proof 一律不成立 | 未驗 |
| （proof 的整體保證） | `glossary-links` | 在 fixer 成品上任意插一個字，proof 一定拒絕 | — |
| f53cb95a Accept 帶 charset 就整個作廢 | `post-content-negotiation` | 跟參考模型一致；q 以外的參數、順序、讀不懂的片段都不影響結果 | 是 |
| c248aa74 已讀紀錄壞一筆就整包清空 | `reading-tracker` | 壞資料不連累合法紀錄；解析冪等 | 是 |
| bca62030 slug `__proto__` 污染原型 | `reading-tracker` | 一串隨機操作後，清單與每篇狀態跟簡單模型一致（slug 混進原型名稱） | 是 |
| 89c322d7 後端回不明 id 時無限 POST、批次超過 keepalive 上限 | `human-signals` | 同步一定會停；每批 ≤ 50 筆、≤ 60,000 bytes | 是 |
| c97b05af 已同步事件更新沿用舊 eventId | `human-signals` | 被拒收的不再送；最新的中途離開指標送得上去 | 是 |
| f1a00571 空的 `?`、`#` 過關 | `public-api-url` | 帳密、query、fragment（空的也算）、非 loopback 的 http 一律拒絕；正規化冪等 | 是 |
| 9b62f819 重新登入網址沒驗證 | `public-api-url` | 不管後端回什麼，只會導到同一個 API 的 `/auth/github` | 是 |
| 31dbad26、af257c6a 計數器合併取錯邊、吃下回滾 | `article-counter` | 合併取兩邊最大值；回滾就丟錯；交換兩邊結果一樣 | 是（af257c6a） |
| 6805cb54 不存在的日期被 Date.parse 滾到下個月 | `iso-day` | 真的日期都接受且換算回同一天；不存在的日期一律拒絕 | 未驗（舊邏輯在別的檔） |
| e326c6a6、4ba0c5f4 評審判定不在開頭、寫 FAILED 時沒擋 | `mermaid-verdict` | 開頭判定說了算；否則任何 FAIL 就是 FAIL；都沒有才是 judge error | 是 |
| 133ef3c2 model 名稱記錯（Fable 5.2 → Fable 5） | `detect-model` | 表上的 id 加任何前後綴都對；沒列的小版本不能顯示成大版本；opus alias 不會原樣記成 opus | 是 |
| 8a6a7b46、841aa665 新 model 沒有對映 | `detect-model` | 只守住一半：沒列的 id 至少不會被記成別的 model（顯示原始 id） | — |
| f3527a79 w(ﾟДﾟ)w 從中間斷行 | `kaomoji` | 處理過的 kaomoji 沒有斷行機會、只加不改、冪等；一般括號說明不動 | 是 |
| 7ae8c401 kaomoji 範圍與 emoji 檢查 | `kaomoji` | 隨便插一個 emoji 一定抓到；愛心只有在 kaomoji 裡才放行 | 是 |
| ece9950c 泛型票號 SP-N 沒擋 | `text-checkers` | 舊票號前後接什麼都抓到；新票號和 ASP-1 這種字不算 | 是 |
| ebd3e4d5 「迷你」被當代名詞 | `text-checkers` | 插進「迷你」「自我」不會多出違規 | 是 |

合計 34 個 bug-fix commit 有對應的屬性測試（其中 2 個只守住一半）。

## 寫測試時新找到的問題

| 問題 | 嚴重度 | 處理 |
|---|---|---|
| 站內連結檢查：`/en%2F..%2Fabout/` 解碼後繞回 dist 裡的檔案，判有效，Vercel 實際回 404 | 低（沒人這樣寫連結，但跟 22c1e7c1 同一類假綠） | 已修：解碼後還有 `.`／`..` 路徑段就判無效 |
| 已讀統計：slug 剛好叫 `constructor`、`valueOf` 時，`getStats(對照表)` 讀到 Object.prototype，判成「過期」 | 低（頁面本身用 null-prototype 物件，匯入 JSON 才可能碰到） | 已修：對照表只看自己有的 key |
| Mermaid 評審：回 `判定：_FAIL_ PASS` 會被判 PASS；`__FAIL__` 被當成 judge error 只警告 | 中（gate 直接被繞過） | 已修：判定字的邊界不把 `_` 當字母 |
| model 名稱：`claude-sonnet-5-5` 顯示成「Sonnet 5」；`claude-fable-5-20261101` 顯示成「Fable 5.2」 | 中（frontmatter 會記錯 model，跟 133ef3c2 同一類） | 已修：比對要在版本號結尾停住；補上 Sonnet 5.5、Haiku 5.5 |
| 代名詞檢查：「來自我們」裡的「自我」被整段遮掉，真的「我們」漏抓 | 低 | 未修，用 `it.fails` 記下（「自我」本身有歧義，要連「來自我的」「出自我手」一起想） |
| Accept 協商：參數值是帶逗號的引號字串（`foo="a,b"`）時切錯 | 極低 | 不修：f53cb95a 刻意換取寬鬆解析，測試檔註明為已知邊界 |
| kaomoji 偵測：片假名中點 `・` 會讓（史蒂夫・賈伯斯）被當成 kaomoji 加上不斷行 | 極低（目前文章裡沒有這種括號） | 不修：拿掉 `・` 會漏掉 (・_・)；測試檔註明為已知取捨 |
| kaomoji 偵測：全 ASCII 的臉不偵測，(^ ^) 會在空格斷開 | 極低（目前文章裡沒有這種臉） | 不修：測試檔註明為已知取捨；第一版產生器因為放了 `^` 而偶爾失敗，才發現這條邊界 |

## 沒寫成屬性測試的 bug

git 歷史裡 `fix:` 開頭的 commit 約 945 個，動到程式（不是文章、文件）的約 254 個。這批沒涵蓋的主要是：

- **舊版 emoji gate（約 44 個，2026-08-19 那一串）**：那套逐層解碼的實作已在 7b817112 整個換成「只看新增行」的小腳本，修的程式碼已經不存在。
- **流程與環境**：tribunal／pipeline 的 shell 編排、逾時、子行程、quota（約 20 個）；CI workflow、hook、lint 設定（約 30 個）；網路重試與 socket 錯誤（約 10 個）。這些的「規則」大多是「某個情況要 fail closed」，比較適合整合測試，不是隨機輸入。
- **外部事實**：例如 c1b9d186（浮動 alias `opus` 已經指到新版，常數卻還停在舊版）。程式照規則跑，錯的是「alias 現在指向哪」這個事實，隨機輸入測不出來。
- **畫面與內容**：CSS、元件、主題、文章修正、品牌改名的批次修改。這類靠截圖與 uiux-auditor，不是屬性測試的強項。

要接著擴充，優先挑「輸入是字串或資料結構、輸出可以被規則描述」的純函式：`scripts/check-jingjing.mjs` 的 allowlist 解析（fede520e、1c15dce4）、`src/utils/tribunal-scores.ts`（1c5363f3、6de1a365）、`scripts/validate-posts.mjs` 的版本感知規則（0dc99fc9）。
