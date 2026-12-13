# site · Astro 博客

Vercel 的 Root Directory 指向本目录。

```bash
npm install
npm run dev     # http://127.0.0.1:4321
npm run build   # 输出到 dist/
```

## 写文章

在 `src/content/posts/` 新建 `.md`，frontmatter 字段见仓库根 README。

## 目录

| 路径 | 作用 |
|---|---|
| `src/content/posts/` | 文章（唯一需要手动编辑的地方）|
| `src/pages/` | 路由：首页、/blog、类型页、标签页 |
| `src/components/` | Hero / About / Works / LatestPosts / PostCard / TagFilter / Chat / Footer |
| `src/styles/global.css` | 全部样式（含深色模式）|
| `public/assets/avatar.jpg` | 头像 |
| `vercel.json` | `/api/chat` 转发到 Cloudflare Worker |
