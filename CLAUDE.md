# 專案規則
- 本專案有兩個版本：Android APP（`app/`）與單檔網頁版（`web/index.html`）。
- **任何功能、文字、公式、圖示的更新，APP 與網頁版必須同步修改**，並同一次提交推送。
- 推送後 CI 會自動編譯 APP 發布開發版；網頁版由 `pages.yml` 部署到 GitHub Pages。
- 正式版需手動觸發 `Android CI` workflow 並填版本號（x.y.z）。
- 操作說明書（網頁版 `web/index.html` 內的 `MAN` 資料、APP 的 `ui/Manual.kt`）內容相同；新增或修改功能時，說明書也要同步更新，兩邊文字需一致。
- 工程圖產生器（網頁版 `web/index.html` 的 `<script id="drawing">`）是 APP 與網頁版共用的繪圖程式；APP 透過 `app/src/main/assets/drawing.js` 使用它。工程圖由 `web/springpath.js`（與 3D `spring3d.js` 共用的中心線幾何）投影而成，sync 會把它一併放進 `drawing.js`。修改 `springpath.js`、`calc` 或 `drawing` script 後，需執行 `python3 tools/sync_drawing.py` 更新 assets（CI 編譯前也會自動執行）。


- 表面處理／熱處理、扭力自由角度 α0／旋向、拉伸鉤型等欄位，APP 的對應程式在 `ui/Treat.kt` 與 `ui/Screens.kt`；網頁版 `SURF/HTS/treatCheck` 改動時兩邊要同步。
- 3D 模型只在網頁版（`web/spring3d.js` + `web/vendor/`）；APP 的 3D 按鈕用瀏覽器開啟 Pages 網頁並以 `#s3d=<JSON>` 帶入規格。

- 自動化測試在 `tests/`（`cd tests && npm install && npm test`；e2e 需 Playwright）：`calc.test.js` 計算基準、`e2e.test.js` 網頁操作、`consistency.test.js` 檢查 APP 與網頁一致（drawing.js 是否已 sync、Manual.kt 與 MAN、材質表）。CI 在編譯前先跑，失敗不發版。改公式或功能時，同步更新測試的基準值。
- 說明書 `MAN`（網頁版）是單一來源：改完後執行 `python3 tools/gen_manual_kt.py` 重新產生 APP 的 `ui/Manual.kt`，再用 `NODE_PATH=$(npm root -g) node tools/make_manual_pdf.js <版本號>` 重做 PDF。
- 專案管理（專案→規格項目、狀態、備註、版本記錄、匯出／匯入）：網頁版在 `index.html` 的 `pj*` 函式（存 localStorage），APP 在 `ui/Projects.kt`（存 filesDir/projects.json）；兩邊資料格式相同，專案檔 `.springproj.json` 互通。
