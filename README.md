# Digital-Twin · 个人博客 + 数字分身

线上地址：https://harveydu.top

## 结构

```
Digital-Twin/
├── site/          ← Astro 博客（Vercel 的 Root Directory）
│   ├── src/content/posts/   ★ 写文章只改这里
│   ├── src/pages/           路由
│   ├── src/components/      组件
│   └── vercel.json          /api/chat 转发到 Cloudflare Worker
├── legacy/        ← 旧的静态版主页（回退用，不部署）
├── cloudflare/    ← Worker 源码（聊天的后端）
├── docs/          ← 原始素材与笔记
└── backups/       ← 本地快照（未提交）
```

## 本地预览

```bash
cd site
npm install
npm run dev        # http://127.0.0.1:4321
```

## 写一篇新文章

在 `site/src/content/posts/` 新建 `.md`：

```yaml
---
title: 文章标题
date: 2026-12-20
type: 长文          # 长文 | 问题卡 | 收录
tags: [项目复盘]     # 项目复盘 工程判断 架构表达 调试 部署 AI应用 售前 知识管理
description: 一句话摘要
draft: false        # 写一半时设 true
---

正文用 Markdown。
```

保存后列表、标签页、类型页全部自动更新。

## 技术栈

| 层 | 用什么 |
|---|---|
| 站点 | Astro 5（静态生成） |
| 托管 | Vercel（自定义域名 harveydu.top） |
| 聊天后端 | Cloudflare Worker → opencode-go / DeepSeek |
| 文章检索 | 构建时生成 `/search-index.json`，前端 `public/retrieval.js` 本地打分（无需向量库）|
| DNS | Cloudflare |


## 本地收录别人的文章（不进站点）

全文收录只留在本机，**不进博客、不提交、不部署**（`docs/reading/` 已 gitignore）。

```bash
# 1. 把链接写进 links.txt（一行一个）
node tools/import-reading.mjs links.txt     # 抓取 → docs/reading/*.md

# 2. 本地搜
node tools/search-reading.mjs 售前
node tools/search-reading.mjs "怎么判断系统能力"
node tools/search-reading.mjs --list
```

- 导入会自动剥掉导航/目录/评论等外壳，只留正文
- 抓取失败的链接会跳过并报告，可单独重试
- 已存在同名文件自动跳过
