# 旧版静态主页（回退用）

完整可运行的单文件版本，不含 Astro。

## 如果 Astro 版出问题，这样回退

Vercel → 项目 Settings：
- Root Directory：`legacy`
- Framework Preset：`Other`
- Build Command：留空
- Output Directory：留空

重新部署即可恢复旧版页面。聊天仍走 `/api/chat` → Cloudflare Worker（`legacy/vercel.json` 已配好）。
