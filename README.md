# 杜航宇 · 个人主页 + 数字分身

双击 `index.html` 即可使用，聊天由真实大模型（DeepSeek）回答。

```
浏览器(index.html)  →  Cloudflare Worker  →  opencode-go / DeepSeek
                          ↑ API Key 藏在这里，页面源码看不到
```

## 文件说明

| 文件 | 作用 |
|------|------|
| `index.html` | 页面 + 聊天界面（**双击这个用**） |
| `assets/avatar.jpg` | 头像 |
| `cloudflare/worker.js` | 云端代理源码（已部署，留档用） |
| `cloudflare/部署说明.md` | 部署步骤（重装/换账号时看） |

## 日常使用

双击 `index.html`，直接聊天。无需启动任何服务、无需命令行。

## 可能要改的两个地方

**1. 换 Worker 地址**（比如 Worker 删了重建）
打开 `index.html`，搜索 `API_ENDPOINT`，改这行：

```js
var API_ENDPOINT = "https://你自己的worker地址.workers.dev";
```

只填到 `.workers.dev` 为止，不要加 `/api/chat`。

**2. 改数字分身的说话风格**
同样在 `index.html` 里，搜索 `system:`，改那段提示词，刷新页面生效。

**3. 换模型**
改 `cloudflare/worker.js` 里的 `DEFAULT_MODEL` → 重新 Deploy 到 Cloudflare。
当前用 `deepseek-v4.1-flash`（响应约 2-3 秒）。

## 常见问题

| 现象 | 原因 | 解决 |
|------|------|------|
| 聊天报 `连不上模型服务` | Worker 被删 / 地址变了 / 断网 | 浏览器直接开 Worker 地址，应显示「数字分身 Worker 运行中 ✓」 |
| 聊天报 `upstream 401` | Worker 里没有 API Key | Settings → Variables and Secrets → 加 Secret `OPENCODE_API_KEY` → 点 Deploy |
| 聊天报 `upstream 4xx` 其它 | 模型名不对 | 改 `worker.js` 的 `DEFAULT_MODEL` 重新部署 |
| 完全没反应 | 页面脚本被拦 | F12 看 Console 报错 |

## 以后要公开部署

1. **加白名单**：Worker → Settings → 加 Text 变量 `ALLOWED_ORIGINS`，填正式域名
   （⚠️ 不要填 `null`，本地双击打开时 Origin 就是 `null`，会被锁在门外）
2. **传页面**：`index.html` + `assets/` 传到 GitHub Pages / Cloudflare Pages
3. 页面源码里没有 Key，可以安全公开
