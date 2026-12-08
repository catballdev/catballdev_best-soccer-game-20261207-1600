[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/catballdev/catballdev_best-soccer-game-20261207-1600/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/catballdev/catballdev_best-soccer-game-20261207-1600/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

# 午夜盃 MIDNIGHT CUP

一款 5 對 5 夜間霓虹足球遊戲，Canvas 2D 渲染，桌面瀏覽器開啟 `game/index.html` 即可離線遊玩，零網絡請求、零外部檔案。

玩家控制青色霓虹隊「霓虹海豚 Neon Dolphins」，對抗品紅色 AI 隊「午夜狐狸 Midnight Foxes」。每隊 1 名龍門員加 4 名外場球員，比賽長 120 秒，入球後中圈重開，完場有完場畫面（最終比數、入球者、最佳球員）並可重新開始。

## 操作

- WASD／方向鍵：移動當前控制球員（自動切換控球者或最接近球的隊友）
- 空白鍵：射門（按住儲力，放開起腳）
- X：傳球給最佳位置隊友；滑鼠點選隊友亦可傳球
- Shift：衝刺（消耗體力）
- 滑鼠點選球場：指示走位；所有選單按鈕可點擊

## 設計

- 持球 AI 以效用評分在射門、傳球、盤帶、控球之間選擇；無球球員每 tick 獲派角色（追球、逼搶、補位、盯人、接應、前插、企位），保持隨球移動的隊形；龍門員沿龍門線跟球橫移、收窄角度、延遲反應後撲救。
- 難度三級（業餘、職業、傳奇）只改變反應時間、決策間隔、決策噪聲與瞄準誤差，永不改變移動速度或物理。
- 足球有高度與弧線，影子與球身分離；入球有 GOAL 橫幅、粒子與觀眾歡呼（WebAudio 合成，零外部音檔）。
- 無輸入 15 秒後進入演示模式，AI 對 AI 自動比賽。
- 全部隨機數經種子化產生器，模擬固定步長 1/60，結果可重現。

## 結構

- `game/index.html` — 頁面骨架（1280×800 canvas）
- `game/src/config.js` — 常數（場地、物理、難度、顏色）
- `game/src/rng.js` — 種子化偽隨機數產生器
- `game/src/model.js` — 比賽狀態、計分、時鐘、階段狀態機
- `game/src/physics.js` — 足球運動、碰撞、控球與搶斷
- `game/src/ai.js` — 效用評分決策、角色指派、龍門員
- `game/src/render.js` — 夜間球場、看台、泛光燈、球員、足球、粒子
- `game/src/hud.js` — 計分板、橫幅、開賽與完場畫面
- `game/src/audio.js` — WebAudio 合成音效
- `game/src/input.js` — 鍵盤與滑鼠輸入
- `game/src/main.js` — 主迴圈、演示模式、截圖模式
- `main.ts` — 交件程式（複製 game/ 與 screenshots/ 至輸出目錄並寫入 dossier.json）

截圖模式：`game/index.html?shot=start|play|goal|end&seed=7` 直接進入指定畫面。
