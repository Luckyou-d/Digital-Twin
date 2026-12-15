#!/usr/bin/env node
/**
 * 本地检索 docs/reading/ 里收录的文章（不联网、不上传）
 *
 * 用法：
 *   node tools/search-reading.mjs 部署
 *   node tools/search-reading.mjs "怎么判断系统能力"
 *   node tools/search-reading.mjs --list
 */

import fs from 'node:fs/promises';
import path from 'node:path';

const DIR = 'docs/reading';

function normalize(s) {
  return String(s || '').toLowerCase().replace(/[\s，。、；：！？""''（）()【】\[\]{}<>《》\-_/\\|~`!@#$%^&*+=.,:;?"']+/g, '');
}

function termsOf(q) {
  const out = {};
  (q.toLowerCase().match(/[a-z0-9][a-z0-9+#.\-]{1,}/g) || []).forEach((w) => (out[w] = (out[w] || 0) + 2));
  const han = q.replace(/[^\u4e00-\u9fa5]/g, '');
  for (let i = 0; i < han.length - 1; i++) {
    const g = han.slice(i, i + 2);
    out[g] = (out[g] || 0) + 1;
  }
  return out;
}

function countOf(hay, needle) {
  let n = 0, i = 0;
  while ((i = hay.indexOf(needle, i)) !== -1) { n++; i += needle.length; }
  return n;
}

function parseFrontmatter(md) {
  const m = md.match(/^---\n([\s\S]*?)\n---\n?/);
  if (!m) return { meta: {}, body: md };
  const meta = {};
  for (const line of m[1].split('\n')) {
    const mm = line.match(/^(\w+):\s*(.*)$/);
    if (mm) meta[mm[1]] = mm[2].replace(/^["']|["']$/g, '');
  }
  return { meta, body: md.slice(m[0].length) };
}

function snippets(text, terms) {
  // 找命中最多的段落，截 120 字上下文
  const paras = text.split(/\n{2,}/);
  let best = '', bestScore = 0;
  for (const p of paras) {
    const np = normalize(p);
    let sc = 0;
    for (const k in terms) sc += countOf(np, k);
    if (sc > bestScore) { bestScore = sc; best = p; }
  }
  return best.replace(/\s+/g, ' ').slice(0, 160);
}

async function main() {
  const args = process.argv.slice(2);
  if (!args.length || args[0] === '-h' || args[0] === '--help') {
    console.log('用法: node tools/search-reading.mjs <关键词>');
    console.log('      node tools/search-reading.mjs --list');
    process.exit(0);
  }
  let files = [];
  try {
    files = (await fs.readdir(DIR)).filter((f) => f.endsWith('.md'));
  } catch {
    console.log('还没有收录内容，先运行: node tools/import-reading.mjs links.txt');
    process.exit(0);
  }
  if (!files.length) { console.log('docs/reading 是空的'); process.exit(0); }

  const docs = [];
  for (const f of files) {
    const md = await fs.readFile(path.join(DIR, f), 'utf8');
    const { meta, body } = parseFrontmatter(md);
    docs.push({ file: f, meta, body });
  }

  if (args[0] === '--list') {
    docs.forEach((d, i) => console.log(`${i + 1}. ${d.meta.title || d.file}\n   ${d.meta.source || ''}`));
    return;
  }

  const query = args.join(' ');
  const terms = termsOf(query);

  const scored = docs
    .map((d) => {
      const hay = normalize((d.meta.title || '') + ' ' + d.body);
      let sc = 0;
      for (const k in terms) {
        const w = terms[k];
        sc += w * Math.min(countOf(hay, k), 10);
        if (normalize(d.meta.title || '').includes(k)) sc += w * 6;
      }
      return { ...d, score: sc };
    })
    .filter((d) => d.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  if (!scored.length) {
    console.log(`没有命中「${query}」的文章`);
    return;
  }

  scored.forEach((d, i) => {
    console.log(`\n${i + 1}. ${d.meta.title || d.file}（相关度 ${d.score}）`);
    console.log(`   ${d.meta.source || ''}`);
    const s = snippets(d.body, terms);
    if (s) console.log(`   …${s}…`);
  });
}

main();
