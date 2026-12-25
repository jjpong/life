# 虛擬健身房原始碼

成品是上一層的 `virtual-gym.html`，單一檔案，用瀏覽器打開就能用。要修改請改 `src/`，再重新產生：

```
npm install
npm run build
```

- `moves.js`：動作資料與姿勢　`gym.js`：場地與器材位置　`avatar.js`：角色造型
- `count.js`：鏡頭計次規則　`pose.worker.js`、`cam.js`：骨架辨識與攝影機
- `place.js`：鏡頭擺放建議（文字與示意圖，圖由動作姿勢自動畫）
- `sound.js`：音效（程式合成）與語音（裝置內建朗讀）　`coach.js`：教練風格與台詞，要改台詞改這裡
- `gesture.js`：沒在訓練時，用鏡頭認打招呼動作
- `firenet.js`、`config.js`：多人連線（Firebase 即時資料庫，匿名登入）　`net.js`：資料檢查與連不上時的備用模式
- `database.rules.json`：資料庫安全規則。改了這個檔案，要到 Firebase 主控台的「規則」貼上並發布才會生效

資料庫只存「現在誰在場、在做什麼」，離開就刪除，不存運動紀錄。`config.js` 的 apiKey 是 Firebase 網頁用的公開識別碼，不是密碼。

攝影機影像只在使用者的裝置上處理，不錄影也不上傳。第一次使用鏡頭計次時，會從 jsDelivr 和 Google 下載辨識程式與模型。

使用的套件：three.js（MIT）、LiteRT.js（Apache 2.0；`src/litert.js` 是打包後的版本，已移除自動要求顯示卡的部分）、MediaPipe Pose Landmarker 模型（Google）、Firebase JS SDK（Apache 2.0）、Barlow Condensed 字型（SIL OFL 1.1）。
