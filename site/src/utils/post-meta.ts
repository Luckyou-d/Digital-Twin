import { getCollection } from 'astro:content';

/** Markdown → 纯文本（估算字数用） */
export function plainText(md: string): string {
  return md
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[#>*_`|~]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** 中文按字计，英文按词计，粗略估算 */
export function countWords(md: string): number {
  const text = plainText(md);
  const han = (text.match(/[\u4e00-\u9fa5]/g) || []).length;
  const words = (text.replace(/[\u4e00-\u9fa5]/g, ' ').match(/[A-Za-z0-9]+/g) || []).length;
  return han + words;
}

/** 每分钟约 400 字 */
export function readingMinutes(md: string): number {
  return Math.max(1, Math.round(countWords(md) / 400));
}

/** 按日期倒序列出已发布文章 */
export async function sortedPosts() {
  const posts = await getCollection('posts', ({ data }) => !data.draft);
  return posts.sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());
}
