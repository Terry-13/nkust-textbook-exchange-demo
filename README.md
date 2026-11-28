# 高科大二手教科書交換

國立高雄科技大學教科書交換平台。網站程式不使用 npm、pip 或第三方前端套件；正式多人版的登入與資料儲存使用 Supabase Auth、PostgreSQL REST API。

## 目前有兩種運作方式

- **正式多人版（docs/）**：設定 Supabase 後，使用 Google OAuth 登入，限制已驗證的 @nkust.edu.tw 信箱，教科書、交換詢問與狀態歷程寫入共用資料庫。
- **展示預覽**：尚未填入 Supabase 設定時，載入範例資料；試刊登和狀態變動只存在目前瀏覽器，不會與其他人同步。
- **Python 課程版本（app.py）**：使用 Python 標準函式庫與 SQLite，可在本機示範資料結構及單機流程；它目前不提供正式的學校帳戶登入或多人線上資料庫。

## 正式版首次設定

1. 建立 Supabase 專案，記下 Project URL 和公開用的 publishable/anon key。
2. 在 Supabase 的 SQL Editor 執行 supabase/schema.sql。資料表包含教科書、交換詢問、教科書狀態歷程和 Row Level Security 權限；搜尋索引使用 PostgreSQL B-tree。
3. 在 Supabase Authentication 的 Google Provider 設定中啟用 Google 登入。依 Supabase 畫面提供的 callback URL，在 Google Cloud OAuth 設定中新增重新導向 URI。Google OAuth Client Secret 只填在 Supabase 控制台，絕不可放進網站檔案。
4. 在 Supabase Authentication → URL Configuration，設定正式網站網址，並加入本機預覽網址和 GitHub Pages 網址為 Redirect URLs。例如本機 http://127.0.0.1:8000/，正式網址則使用你的 GitHub Pages 網址。
5. 編輯 docs/config.js，將 supabaseUrl 和 publishableKey 換成 Supabase 專案值。這兩項是瀏覽器端公開設定，資料保護依靠資料庫 RLS。不要填 service_role key。
6. 把 docs/ 設為 GitHub Pages 的來源資料夾（Settings → Pages → Deploy from a branch → main → /docs）。GitHub Pages 發布後，重新確認該完整網址已加到 Supabase Redirect URLs。

Google OAuth 仍需由你自己的 Google Cloud／Supabase 帳戶完成設定。我無法替你建立這些帳戶或代填 OAuth 私密金鑰；絕不要把學校密碼、Google client secret 或 service_role key 傳到聊天或提交到公開 repository。

## 登入限制與使用者資料

正式前端只接受已驗證的 @nkust.edu.tw Google 帳戶，資料庫 RLS 也會阻擋其他網域帳戶讀寫平台資料。這只能證明能使用高科大網域信箱；校方信箱畢業後會保留，因此不能證明帳戶持有人目前仍在學。平台不公開刊登者信箱；使用者可建立教科書刊登、傳送交換詢問、回覆詢問及更新自己的教科書狀態。

資料庫尚未連接 Supabase 前，網站只會是展示預覽，不能當作已上線的多人服務。

## 本機預覽

在專案目錄執行 Python 標準函式庫提供的靜態伺服器，例如 python -m http.server 8000 --directory docs，然後開啟 http://127.0.0.1:8000/。也可使用 Python 專案的 run.bat 啟動 app.py，該版本僅供本機課程示範。

## 專案結構

- docs/index.html、docs/style.css、docs/app.js：正式網站與展示預覽，共用一套響應式介面。
- docs/config.js：Supabase 專案公開設定，初始值為佔位文字。
- supabase/schema.sql：正式多人版資料表、索引、觸發器與 RLS 規則。
- app.py、avl_index.py：本機 Python 標準函式庫版本與 AVL 樹索引。

