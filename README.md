# Digital-Twin · 个人主页 + 博客 + 数字分身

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
