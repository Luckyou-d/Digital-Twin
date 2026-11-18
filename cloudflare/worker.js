/**
 * 杜航宇 · 数字分身 Cloudflare Worker
 * ------------------------------------------------------------
 * 作用：浏览器直连 opencode-go 会被 CORS 拦截，这个 Worker 站在中间，
 *      带上 Key 转发请求，并给浏览器补上 CORS 头。
 *
 * 部署步骤（全在网页上点，不用命令行）：
 *   1. 打开 https://dash.cloudflare.com → 左侧 Workers & Pages
 *   2. Create → Worker → 起个名字（如 digital-twin）→ Deploy
 *   3. 点 Edit code，把本文件内容全选粘贴覆盖 → Deploy
 *   4. 回到 Worker 页面 → Settings → Variables and Secrets → Add
 *        类型：Secret   名称：OPENCODE_API_KEY   值：oc_sk_你的key
 *      （可选）类型：Text  名称：ALLOWED_ORIGINS  值：你的网页地址
 *   5. 复制 Worker 地址，形如 https://digital-twin.xxx.workers.dev
 *      填到 index.html 里的 API_ENDPOINT
 *
 * 安全说明：Key 只存在 Worker 的 Secret 里，永远不会出现在浏览器。
 */

const UPSTREAM = "https://opencode.ai/zen/go/v1/chat/completions";
const DEFAULT_MODEL = "deepseek-v4.1-flash";

// 单次请求限制，防止被人刷额度
const MAX_MESSAGES = 30;
const MAX_BODY_BYTES = 100 * 1024; // 100KB
const MAX_TOKENS = 1024;

function corsHeaders(origin, env) {
  const allow = (env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);

  // 没配置白名单 → 允许所有来源（方便起见）
  let allowOrigin = "*";
  if (allow.length > 0) {
    allowOrigin = allow.includes(origin) ? origin : allow[0];
  }

  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Methods": "POST, OPTIONS, GET",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
}

function json(body, status, origin, env) {
  return new Response(JSON.stringify(body), {
    status: status,
    headers: Object.assign(
      { "Content-Type": "application/json; charset=utf-8" },
      corsHeaders(origin, env)
    ),
  });
}

function makeSessionId() {
  return "sess-" + Date.now() + "-" + Math.random().toString(36).slice(2, 10);
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const url = new URL(request.url);

    // 预检
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(origin, env) });
    }

    // 健康检查：浏览器直接访问 Worker 地址时看到这个，说明部署成功
    if (request.method === "GET") {
      return new Response("数字分身 Worker 运行中 ✓  请用 POST /api/chat", {
        status: 200,
        headers: Object.assign(
          { "Content-Type": "text/plain; charset=utf-8" },
          corsHeaders(origin, env)
        ),
      });
    }

    if (request.method !== "POST" || !url.pathname.endsWith("/api/chat")) {
      return json({ error: "not found" }, 404, origin, env);
    }

    // 白名单配置了但来源不在其中 → 拒绝（防止别人盗用你的额度）
    const allow = (env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
    if (allow.length > 0 && origin && !allow.includes(origin)) {
      return json({ error: "origin not allowed" }, 403, origin, env);
    }

    let raw;
    try {
      raw = await request.text();
    } catch (e) {
      return json({ error: "read body failed" }, 400, origin, env);
    }
    if (raw.length > MAX_BODY_BYTES) {
      return json({ error: "body too large" }, 413, origin, env);
    }

    let payload;
    try {
      payload = JSON.parse(raw || "{}");
    } catch (e) {
      return json({ error: "invalid json" }, 400, origin, env);
    }

    let messages = Array.isArray(payload.messages) ? payload.messages : [];
    messages = messages
      .filter((m) => m && typeof m.content === "string" && (m.role === "user" || m.role === "assistant" || m.role === "system"))
      .map((m) => ({ role: m.role, content: m.content.slice(0, 8000) }))
      .slice(-MAX_MESSAGES);

    if (messages.length === 0) {
      return json({ error: "messages required" }, 400, origin, env);
    }

    const outBody = JSON.stringify({
      model: DEFAULT_MODEL,
      messages: messages,
      max_tokens: Math.min(Number(payload.max_tokens) || MAX_TOKENS, MAX_TOKENS),
      stream: false,
    });

    let upRes;
    try {
      upRes = await fetch(UPSTREAM, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": "Bearer " + (env.OPENCODE_API_KEY || ""),
          "x-opencode-session": makeSessionId(),
        },
        body: outBody,
      });
    } catch (e) {
      return json({ error: "upstream unreachable: " + e.message }, 502, origin, env);
    }

    const text = await upRes.text();

    if (!upRes.ok) {
      // 不把上游原始错误里的敏感信息透传出去，只透传简述
      let msg = text.slice(0, 300);
      return json({ error: "upstream " + upRes.status, detail: msg }, 502, origin, env);
    }

    return new Response(text, {
      status: 200,
      headers: Object.assign(
        { "Content-Type": "application/json; charset=utf-8" },
        corsHeaders(origin, env)
      ),
    });
  },
};
