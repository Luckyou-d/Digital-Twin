import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';

/** Markdown → 纯文本，只保留可检索的文字 */
function toPlain(md: string): string {
  return md
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/[*_`]/g, '')
    .replace(/^\s*[-+]\s+/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    .replace(/\|/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

type Chunk = {
  slug: string;
  title: string;
  section: string;
  text: string;
  tags: string[];
  type: string;
};

export const GET: APIRoute = async () => {
  const posts = (await getCollection('posts', ({ data }) => !data.draft)).sort(
    (a, b) => b.data.date.valueOf() - a.data.date.valueOf()
  );

  const chunks: Chunk[] = [];

  for (const post of posts) {
    const raw = post.body ?? '';
    // 按 H2 切块；第一个 H2 之前的内容归入「概述」
    const parts = raw.split(/\n(?=##\s)/);
    const head = parts.shift() ?? '';
    const lead = toPlain(head);
    if (lead.length > 40) {
      chunks.push({
        slug: post.id,
        title: post.data.title,
        section: '概述',
        text: lead,
        tags: post.data.tags,
        type: post.data.type,
      });
    }

    for (const part of parts) {
      const m = part.match(/^##\s+(.+)$/m);
      const section = m ? m[1].trim() : '正文';
      const text = toPlain(part);
      if (text.length < 40) continue;
      chunks.push({
        slug: post.id,
        title: post.data.title,
        section,
        text,
        tags: post.data.tags,
        type: post.data.type,
      });
    }
  }

  const payload = {
    posts: posts.map((p) => ({
      slug: p.id,
      title: p.data.title,
      date: p.data.date.toISOString().slice(0, 10),
      type: p.data.type,
      tags: p.data.tags,
      description: p.data.description,
    })),
    chunks,
  };

  return new Response(JSON.stringify(payload), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
