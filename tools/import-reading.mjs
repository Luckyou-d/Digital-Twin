#!/usr/bin/env node
/**
 * 批量收录：把文章抓成本地 Markdown，存进 docs/reading/
 *
 * 用法：
 *   node tools/import-reading.mjs links.txt
 *   node tools/import-reading.mjs https://example.com/a  https://example.com/b
 *
 * links.txt：一行一个 URL，空行和 # 开头的行会被忽略
 *
 * 特点：
 *   - 不做任何“阅读模式”算法，只做结构抽取（article/main/body + 段落）
 *   - 抓取失败就跳过并汇报，不中断
 *   - 已存在同名文件时跳过（避免重复导入）
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { existsSync } from 'node:fs';

const OUT_DIR = 'docs/reading';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36';

function slugify(s, fallback = 'article') {
  const ascii = String(s || '')
    .toLowerCase()
    .replace(/[^\w\u4e00-\u9fa5]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return ascii || fallback;
}

function decodeHtml(buf, contentType) {
  const head = buf.subarray(0, 2000).toString('latin1');
  const m = head.match(/charset=["']?([\w-]+)/i);
  const cs = (m ? m[1] : (contentType?.match(/charset=([\w-]+)/i)?.[1] || 'utf-8')).toLowerCase();
  try {
    return new TextDecoder(cs === 'gb2312' ? 'gbk' : cs).decode(buf);
  } catch {
    return buf.toString('utf8');
  }
}

function stripTags(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ');
}

const NOISE_RE = /class=["'][^"']*(?:toc|catalog|breadcrumb|comment|share|related|pagination|toolbar|sidebar|navbar|menu|footer|header|tags|meta)[^"']*["']|id=["'][^"']*(?:toc|catalog|comment|share|related|pagination|sidebar|menu)[^"']*["']/i;

/** 粗粗剥掉导航/侧栏/目录/评论这些壳，尽量只留正文 */
function stripNoise(html) {
  let out = html;
  for (const tag of ['nav', 'header', 'footer', 'aside', 'form']) {
    out = out.replace(new RegExp(`<${tag}[\\s\\S]*?<\\/${tag}>`, 'gi'), ' ');
  }
  // 带噪声 class/id 的块（非嵌套安全，但对常见结构够用）
  out = out.replace(/<(div|section|ul|ol)[^>]*>/gi, (m) => (NOISE_RE.test(m) ? '<!--NOISE-->' : m));
  out = out.replace(/<!--NOISE-->/g, '');
  return out;
}

function pickBlock(html) {
  const cleaned = stripNoise(html);
  // 优先级：article → main → 整个 body
  const article = cleaned.match(/<article[\s\S]*?<\/article>/i);
  if (article) return article[0];
  const main = cleaned.match(/<main[\s\S]*?<\/main>/i);
  if (main) return main[0];
  return cleaned;
}

function toMarkdown(block) {
  let h = stripTags(block)
    .replace(/<(h[1-3])[^>]*>([\s\S]*?)<\/\1>/gi, (_, __, t) => `\n\n## ${stripInline(t)}\n\n`)
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (_, t) => `\n- ${stripInline(t)}`)
    .replace(/<(p|div|section|br)[^>]*>/gi, '\n\n')
    .replace(/<\/(p|div|section)>/gi, '\n\n');

  h = stripInline(h);

  return h
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l) => l.length > 1)
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function stripInline(s) {
  return s
    .replace(/<a[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, (_, href, t) => {
      const text = t.replace(/<[^>]+>/g, '').trim();
      return text ? `${text} (${href})` : '';
    })
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function meta(html, prop) {
  const re = new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]+content=["']([^"']*)["']`, 'i');
  const re2 = new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name)=["']${prop}["']`, 'i');
  return (html.match(re) || html.match(re2) || [])[1] || '';
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchWithRetry(url, tries = 3) {
  let lastErr;
  for (let i = 1; i <= tries; i++) {
    try {
      return await fetch(url, {
        headers: { 'User-Agent': UA },
        redirect: 'follow',
        signal: AbortSignal.timeout(25000),
      });
    } catch (e) {
      lastErr = e;
      if (i < tries) {
        console.warn(`  重试 ${i}/${tries - 1}（${e.cause?.code || e.message}）`);
        await sleep(1500 * i);
      }
    }
  }
  throw lastErr;
}

async function fetchOne(url) {
  const res = await fetchWithRetry(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const html = decodeHtml(buf, res.headers.get('content-type'));

  const title =
    meta(html, 'og:title') ||
    (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1]?.trim() ||
    url;

  const desc = meta(html, 'og:description') || meta(html, 'description') || '';
  const author = meta(html, 'author') || meta(html, 'article:author') || '';
  const site = meta(html, 'og:site_name') || new URL(url).hostname;

  const body = toMarkdown(pickBlock(html));

  return { title: stripInline(title).trim(), desc: stripInline(desc).trim(), author, site, body };
}

async function main() {
  const args = process.argv.slice(2);
  if (!args.length) {
    console.error('用法: node tools/import-reading.mjs links.txt  或  直接跟 URL');
    process.exit(1);
  }

  let urls = [];
  for (const a of args) {
    if (/^https?:\/\//i.test(a)) urls.push(a);
    else {
      const txt = await fs.readFile(a, 'utf8');
      urls.push(
        ...txt
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter((l) => l && !l.startsWith('#'))
      );
    }
  }

  if (!existsSync(OUT_DIR)) await fs.mkdir(OUT_DIR, { recursive: true });

  const today = new Date().toISOString().slice(0, 10);
  let ok = 0, skip = 0, fail = 0;

  for (const url of urls) {
    try {
      const r = await fetchOne(url);
      const slug = slugify(r.title, slugify(new URL(url).pathname || 'article'));
      const file = path.join(OUT_DIR, `${today}-${slug}.md`);
      if (existsSync(file)) {
        console.log(`跳过（已存在）: ${path.basename(file)}`);
        skip++;
        continue;
      }

      const md = `---
title: ${r.title}
date: ${today}
type: 收录
tags: [待归类]
source: ${url}
sourceTitle: ${r.title}
site: ${r.site}
author: ${r.author}
---

> 存于 ${today}｜原文：${url}
> 站点：${r.site}${r.author ? `｜作者：${r.author}` : ''}

${r.body}
`;
      await fs.writeFile(file, md, 'utf8');
      console.log(`✓ ${r.title.slice(0, 40)} → ${path.basename(file)}（正文 ${r.body.length} 字）`);
      ok++;
    } catch (e) {
      console.error(`✗ 失败: ${url}\n   ${e.message}`);
      fail++;
    }
  }

  console.log(`\n完成：成功 ${ok}｜跳过 ${skip}｜失败 ${fail}`);
}

main();
