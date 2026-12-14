# TCPD 警務管理系統

網站入口為 [GitHub Pages](https://zweizz731.github.io/TCPD/)。這是直接發布的靜態網站，無須建置或安裝套件。開發及打包時請保留資源的相對路徑。

## 從功能找到程式

| 功能 | 主要檔案 |
| --- | --- |
| 網頁入口、資源載入、介面樣式 | `index.html`、`css/style.css` |
| 初始化及更新提示 | `js/route.js`、`js/app.js`、`js/version.js` |
| 導覽、共用對話框、跨頁事件 | `js/navigation.js`、`js/actions.js` |
| 總覽與統計 | `js/dashboard.js` |
| 名冊、搜尋、個人檔案、日期與異動 | `js/roster.js`、`js/profile.js`、`js/personnel.js` |
| 部門和警服 | `js/departments.js`、`js/uniforms.js` |
| 裝備清單、領用或兌換裝備表、車輛及共用編輯視窗 | `js/equipment.js`、`js/issuance.js`、`js/vehicles.js`、`js/catalog.js` |
| 行動報名、截止時間、備選、名單順序、出席確認及同步 | `js/signups.js`、`js/supabase.js` |
| 手動公告、名冊跑馬燈、人事異動公告、Discord 晉升公告 | `js/announcements.js`、`js/ticker.js`、`js/notices.js`、`js/promotions.js` |
| 警用文件及獨立罰金計算器 | `js/documents.js`、`js/fines.js` |
| 搶案規則、案件響應優先級、搶劫用具及共通規則 | `js/robbery.js` |
| 階級與部門職位、警局及身分名稱、Discord 晉升公告範本 | `js/station.js`、`js/promotions.js` |
| 權限與系統參數 | `js/permissions.js`、`js/settings.js` |
| Supabase 公開連線設定、登入、同步 | `js/config.js`、`js/supabase.js` |
| 歷史紀錄、備份復原、離線草稿 | `js/archives.js`、`js/images.js`、`js/offline.js` |
| 資料驗證、共用工具、預設清單及圖片 | `js/data.js`、`js/core.js`、`js/seeds.js`、`assets/` |

## 分享頁面連結

切換選單會更新網址，例如 `#officers` 直達警員名冊，`#signups` 直達行動報名。按標題旁的「複製連結」即可分享，也可右鍵點選或長按選單連結。網址只指定選單頁面，不包含搜尋條件、個人檔案或編輯內容。開啟管理頁連結時，如出現登入視窗，請先完成登入。

重新整理會保留目前頁面，瀏覽器的上一頁和下一頁可切換已瀏覽的頁面。未指定頁面或頁面名稱無效時開啟警務總覽。

## 貼上與上傳圖片

階級、部門職位、警局 Logo、警服、物品和車輛均可使用「貼上圖片」或「上傳圖片」。電腦上也可按 Ctrl + V 或 ⌘ + V。警服有兩張圖例，請先選取對應的預覽框。若瀏覽器未開放剪貼簿讀取，可改用快捷鍵或上傳 PNG、JPG、WebP 檔案。圖片預覽確認後，按儲存才會更新。

## 警局設定與階級表

V7.54 的設定集中在「階級表」。點選項目可改名稱、圖片、位置及狀態。新增項目取得固定的數字編號，`station.ranks`、`station.roles` 的陣列順序決定排序。停用會停止新指派，保留現有警員、部門職位和歷史紀錄。先前的 13 個警察階級和 4 個部門職位沿用原有編號。警服、車輛及部門資格仍按原有編號對應，調序不會轉移資格。

`station.identity` 儲存警局資料、身分顯示名稱和公告範本。編輯後連同圖片納入 JSON 備份。公告範本保留一個 `{名單}`，各組標題可插入 `{中文階級}`、`{英文階級}`。網站設定會隨名冊同步，請勿填入密碼或其他機密資訊。

部署 V7.54 前須套用對應的 SQL，更新 `read_state`、`write_state`、`personnel_announcement_audit` 與 `career_history`。舊資料沒有 `station` 時採用原有預設值。一般儲存時不可移除整份階級表，已開啟舊版的裝置應先重新整理。歷程按異動當時的排序判定升降職。

## 載入與相容性

`js/route.js` 在頁首辨識罰金計算器入口。其他腳本使用 `defer`，瀏覽器可同時下載並依序執行。`js/app.js` 最後載入，在同一個閉包內建立各功能，然後綁定事件並開始同步。模組內部的變數留在各自的函式中，跨功能狀態使用 `app.shared`，跨檔呼叫使用各模組回傳的介面。

新增模組時，在 `index.html` 的 `js/app.js` 前加入帶有 `defer data-tcpd` 的腳本標籤，依既有格式附上版本號，再到 `js/app.js` 接上模組。復原 ZIP 依 `data-tcpd` 清單下載並核對所有腳本。原有圖片清單順序對應雲端識別碼，圖片檔名中的 SHA-256 用於驗證備份。

搶案規則沿用 `documents` 的編輯權限及備份格式。首次儲存時才建立 `tcpd-robbery-rules` 文件，其 `description` 依序存放定位字元分欄的案件表、空行及共通規則。表頭是儲存格式的一部分。空表表示案件已清空，只有缺少這份文件時才載入內建九案。優先級直接反向讀取案件表。

搶劫用具首次儲存時建立獨立的 `tcpd-robbery-tools` 文件。`title` 為欄位標題，`description` 每行列一項用具，空行後為下方說明。未建立文件時顯示六項預設用具，手動刪除全部項目後會保留空清單。兩份文件都只在搶案規則頁面顯示。

「領用或兌換裝備表」沿用 `equipmentIssues`、`issuance` 權限與既有備份格式。新增時選擇裝備會建立領用表，輸入兌換物品名稱則建立「物品兌換表」。兌換表將名稱存入 `itemName`，使用 `other` 分類及 `exchange:<表格 ID>` 作為獨立的 `itemId`，不新增裝備或占用裝備清單的領用名額。編輯時保留表格種類及識別碼。頁面依原紀錄分組，領用表在前，物品兌換表在後，組內保留建立順序。

兩種表格均以警員 ID 為鍵，將勾選者各自的正整數件數存入 `quantities`。舊表未記載數量時，每位警員按 1 件計算。表頭加總顯示在表內的警員，切換搜尋條件不影響勾選和合計。編輯時保留已隱藏的既有紀錄及數量。

行動報名可由 `#signups` 直接開啟，集合時間採臺灣時間。`tcpd_signups` 依 PostgreSQL 收到請求的時間排序，同場較早的請求完成後才鎖定名單、核對在職警編及分配順位。送達時間精確到微秒，完全相同時用資料庫連線的程序編號決定先後。只有最後一席可讓同一毫秒送達的人並列。管理編輯附帶版本，避免蓋掉新報名。

V7.48 的報名截止時間採臺灣時間，使用 24 小時制。新增行動時預設與集合時間相同，手動修改後可獨立調整。按「不設截止」或清空截止日期即可取消期限。既有行動預設不限時。到達截止時間時會收起報名欄，已報名者仍可點名。延長截止時間後，有空位的場次會重新開放報名。

部署 V7.48 前須先新增 `tcpd_private.signup_events.deadline` 並更新報名函式。只有資料庫在截止時間前收到的報名才會受理。舊版編輯請求未傳 `deadline` 時保留原值，明確傳入 `null` 才解除截止。網頁依回應的 `serverMs` 與 `deadlineMs` 自動切換狀態。

`attendance` 操作依行動、警員識別碼及報名時間核對單筆報名，勾選時將 `present` 設為真，再按一次即可取消。調整順位保留勾選，換人或移除後重新報名則重新點名。已出席人數包含正取及備選。身分切換時重新讀取名單，公開查詢與公開報名回應不包含 `present`。

部署前須先更新資料庫報名函式，確認 PostgreSQL 的 `track_activities` 已開啟，並由函式擁有者讀取同一資料庫的請求狀態。前端等到伺服器確認才顯示順位。即時通知只傳 `tcpd_signup_signal` 的版號，收到後才讀取名單。報名資料不寫入人事資料或其備份。

## 本機檢查

在儲存庫根目錄執行以下指令，再開啟 `http://127.0.0.1:8000/`。

```sh
node tools/site.mjs
python3 -m http.server 8000 --bind 127.0.0.1
```

檢查工具會核對腳本清單與順序、JavaScript 語法、版本標記和內建圖片的雜湊。它不會連線到正式資料庫。瀏覽器打開的網站則沿用正式 Supabase 連線，請在模擬環境測試會寫入資料的操作。

## 版本與部署

每次更新可執行一次 `node tools/site.mjs --bump`，同步遞增 HTML、CSS 和 JavaScript 的版本標記及資源網址。工具僅修改本機檔案，請再執行 `node tools/site.mjs` 及瀏覽器測試。

部署時將 `index.html`、`.nojekyll`、`assets/`、`css/` 和 `js/` 放在同一層。公開網站不需要測試資料、私人金鑰、含個人資料的 JSON、資料庫 SQL 或完整復原 ZIP。
