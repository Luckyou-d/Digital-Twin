# 站点迁移记录

> 状态：**✅ 已迁移上线（2026-12-13）**。
>
> 生产环境：Vercel → Root Directory = `site`，Framework = Astro，Output = `dist`。
> 旧版静态页归档在仓库根 `legacy/`，可作回退。

---

## 一、最终模块清单

### 页面（Astro 生成）

| 路由 | 类型 | 作用 |
|---|---|---|
| `/` | 手写 | 首页：首屏 + 关于我 + 在做的事 + 数字分身 |
| `/blog` | 手写 | 文章主列表（混排，按日期倒序）|
| `/blog/[slug]` | 自动 | 单篇文章 |
| `/blog/type/[type]` | 自动 | 按体裁筛选：长文 / 问题卡 / 收录 |
| `/tags/[tag]` | 自动 | 按主题筛选 |

次级页面全部由同一份数据自动生成，不单独维护。

### 不做

留言板、账号体系、访问统计面板、相册、网址导航、多级分类、第三套主题。

---

## 二、数据模型

一个目录 `src/content/posts/`，一个 collection，用字段区分。

```yaml
---
title: 手机打不开本地页面的接口请求
date: 2026-11-18
type: 问题卡            # 长文 | 问题卡 | 收录
tags: [调试, 浏览器]     # 起步 5 个标签，上限 8
description: file:// 协议下发请求会被浏览器拦截
draft: false
---
```

标签现状（8 个）：
`项目复盘` `工程判断` `架构表达` `调试` `部署` `AI应用` `售前` `知识管理`

原始素材：根目录 `博客-项目复盘-5个通用工程问题.md`（一文拆 5 篇，已导入）

### 三种 type 的展示差异

| type | 列表卡片 | 文章页 |
|---|---|---|
| 长文 | 显示 description，宽松 | 大标题 + TOC |
| 问题卡 | 紧凑，徽章为实色 | 顶部显示排查步骤结构 |
| 收录 | 显示原文出处 | 含「原文链接」区块 |

---

## 三、目录结构

```
digital-twin/                  ← 仓库根
├── README.md
├── legacy/index.html          ← 旧版归档（回退用）
└── site/                      ← Vercel 的 Root Directory
    ├── astro.config.mjs
    ├── package.json
    ├── vercel.json            ← /api/chat 转发必须在此
    ├── public/
    │   └── assets/avatar.jpg
    └── src/
        ├── styles/global.css
        ├── layouts/Base.astro
        ├── components/
        │   ├── Hero.astro
        │   ├── About.astro
        │   ├── Works.astro
        │   ├── Chat.astro
        │   ├── PostCard.astro      ← 新增：卡片（按 type 变样式）
        │   ├── TagFilter.astro     ← 新增：标签筛选条
        │   └── Footer.astro
        ├── content.config.ts
        ├── content/posts/          ← 只写这里
        └── pages/
            ├── index.astro
            ├── blog/
            │   ├── index.astro
            │   ├── [...slug].astro
            │   └── type/[type].astro
            └── tags/[tag].astro
```

---

## 四、迁移步骤

| # | 动作 | 影响线上？ |
|---|---|---|
| 1 | 整理 `astro-demo` → `site/` | 否 |
| 2 | 填充内容、清理示例文章 | 否 |
| 3 | 推送到分支 `astro` | 否 |
| 4 | Vercel 自动生成预览地址，人工验收 | 否 |
| 5 | Vercel 设置 Root Directory = `site`、Framework = Astro | 是（切换）|
| 6 | 合并 `main`，上线 harveydu.top | 是 |
| 7 | 观察 24 小时，旧 `index.html` 归档保留 | — |

### 回退方案

`legacy/index.html` 保留完整旧版；若 Astro 出问题，把 Vercel Root Directory 改回 `/`、Framework 改回 Other 即可恢复。

---

## 五、迁移时必须记住的 3 件事

1. **`vercel.json` 要跟着搬进 `site/`**，否则 `/api/chat` 转发失效，聊天直接挂
2. **Vercel 构建配置改成**：Framework = Astro，Build Command = `npm run build`，Output Directory = `dist`
3. **`site/` 需要有 `package-lock.json`**，否则构建可能因依赖版本漂移而失败

---

## 六、第二阶段：数字分身接文章

| 能力 | 做法 |
|---|---|
| 知道"当前在读哪篇" | 文章页把 slug 传给聊天组件 |
| 回答"你写过什么" | 构建时生成 `search-index.json`；提问时前端取 top 3 片段，随请求发给 Worker |
| 避免编造 | system prompt 要求"只依据材料回答，注明文章标题"|
| 防滥用 | 每日提问限额 |

体量 < 50 篇时不需要向量库，全文检索足够。

---

## 七、常用命令

```bash
cd astro-demo        # 迁移后为 site/
npm run dev          # 预览 http://127.0.0.1:4321
npm run build        # 构建到 dist/
```

---

## 演示版已完成的部分（可直接迁移）

| 模块 | 文件 | 状态 |
|---|---|---|
| 顶部导航 | `layouts/Base.astro` | ✅ 透明底、彩色链接、右对齐 |
| 首屏双按钮 | `components/Hero.astro` | ✅ 主 CTA + 「看文章」幽灵按钮 |
| 最近写的（首页 3 篇） | `components/LatestPosts.astro` | ✅ 自动取最新 3 篇 |
| 文章卡片（三种类型） | `components/PostCard.astro` | ✅ 长文蓝 / 问题卡紫 / 收录绿 |
| 标签筛选条 | `components/TagFilter.astro` | ✅ 自动汇总，带计数 |
| 主列表 | `pages/blog/index.astro` | ✅ 类型条 + 标签条 + 混排 |
| 类型页 | `pages/blog/type/[type].astro` | ✅ 自动生成 |
| 标签页 | `pages/tags/[tag].astro` | ✅ 自动生成 |
| 详情页 | `pages/blog/[...slug].astro` | ✅ 徽章 + 标签链接 + 自动 TOC |
| 示例内容 | `content/posts/*.md` | 5 篇（2 篇真实问题卡 + 3 篇示例）|

构建结果：14 个页面，约 3.5 秒。

## 迁移时可直接复用，无需重写


---

## 数字分身接文章检索（已上线 2026-12-15）

### 实现
| 环节 | 文件 | 说明 |
|---|---|---|
| 构建时索引 | `src/pages/search-index.json.ts` | 按 H2 切块，去 Markdown 得到纯文本；产出 `/search-index.json` |
| 前端检索 | `public/retrieval.js` | 中文二元组 + 关键词加权 + 小节加成 + 相对阈值过滤 |
| 提示词组装 | `src/components/Chat.astro` | 人设 + 文章清单 + top3 原文片段 + 回答规则 |

### 关键参数
- 命中上限：3 个片段，每篇最多 2 个（保证出处多样）
- 绝对分下限 `MIN_SCORE = 6`，相对阈值 `MIN_RATIO = 0.5`
- 关键词权重 `KEYWORD_WEIGHT = 5`，小节匹配加成 `+12`
- 片段截断 900 字，资料总体积 300~1000 token

### 已验证
| 场景 | 结果 |
|---|---|
| 「你写过什么关于部署的文章」 | 命中 2 篇部署文，回答带《标题》引用 |
| 「你怎么看 Rust 在 AI 领域的应用」 | 正确回答「他没写过」并给联系方式 |
| 「你是谁 / 怎么联系你」 | 无命中 → 退回纯人设，不受检索干扰 |
