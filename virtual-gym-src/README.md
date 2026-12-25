# 虛擬健身房原始碼

成品是上一層的 `virtual-gym.html`，單一檔案，用瀏覽器打開就能用。要修改請改 `src/`，再重新產生：

```
npm install
npm run build
```

- `moves.js`：動作資料與姿勢　`gym.js`：場地與器材位置　`avatar.js`：角色造型
- `count.js`：鏡頭計次規則　`pose.worker.js`、`cam.js`：骨架辨識與攝影機
- `net.js`：多人連線（目前只支援同一台電腦的不同分頁）

攝影機影像只在使用者的裝置上處理，不錄影也不上傳。第一次使用鏡頭計次時，會從 jsDelivr 和 Google 下載辨識程式與模型。

使用的套件：three.js（MIT）、LiteRT.js（Apache 2.0；`src/litert.js` 是打包後的版本，已移除自動要求顯示卡的部分）、MediaPipe Pose Landmarker 模型（Google）、Barlow Condensed 字型（SIL OFL 1.1）。
