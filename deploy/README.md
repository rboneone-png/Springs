# 本機部署（Docker）
1. `docker compose -f deploy/docker-compose.yml up -d --build`，開 http://主機:8080/
2. 3D 與 STEP 需 http/https，用此網址即可，不能用 file://。
3. 在專案管理平台新增「連結」指向此網址。

## 只讓專案成員使用
- 建議（模式 A）：平台的反向代理（Nginx/Traefik 等）先驗證登入與成員，再轉給 8080；容器不要直接對外開放。
- 模式 B：用 `docker-compose.auth.yml`，平台提供驗證網址（已登入成員回 200，否則 401/403）。

更新：`git pull` 後重跑第 1 步。
