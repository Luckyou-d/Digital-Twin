import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const posts = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/posts' }),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    // 体裁：长文 / 问题卡（收录暂未启用，需要时把「收录」加回枚举即可）
    type: z.enum(['长文', '问题卡']).default('长文'),
    tags: z.array(z.string()).default([]),
    description: z.string().default(''),
    cover: z.string().default(''),   // 可选：列表卡片 / 文章头图（图片 URL 或 /assets/xxx.jpg）
    draft: z.boolean().default(false),
  }),
});

export const collections = { posts };

export const POST_TYPES = ['长文', '问题卡'] as const;
