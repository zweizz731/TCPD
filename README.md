# TCPD
Time City Police Department

## 網站檔案

- `index.html` 是 GitHub Pages 入口。
- `css/style.css` 定義主站樣式與手機版排版。
- `js/route.js` 在網頁顯示前判斷罰金計算器的獨立入口。
- `js/app.js` 包含網站功能、Supabase 連線與版本檢查。
- `assets/` 存放內建圖片。檔名中的 SHA-256 用於核對備份，圖片清單的順序對應既有雲端識別碼。

## 本機檢查

在儲存庫根目錄執行以下指令，再開啟 `http://127.0.0.1:8000/`。

```sh
node --check js/route.js
node --check js/app.js
python3 -m http.server 8000 --bind 127.0.0.1
```

本機網頁沿用正式 Supabase 設定。新增、編輯與還原測試請搭配模擬資料來源。

## 更新與部署

版本變更時，同步更新 HTML 的版本註解、版本標籤、頁尾和資源網址的 `?v=`，以及 CSS、JS 檔案首行的版本註解。完整復原 ZIP 會比對這些版本。若新增靜態檔案，請同步檢查 `recoveryFiles()` 的打包內容。

部署時將 `index.html`、`assets/`、`css/`、`js/` 和 `.nojekyll` 放在同一層，保留子資料夾結構。請勿將含個人資料的 JSON、復原 ZIP、SQL 或私人金鑰提交至公開儲存庫。
