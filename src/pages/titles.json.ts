// 全站作品标题索引：搜索框「标题」模式的数据源。
// 子串匹配在客户端完成，不依赖分词，因此标题搜索零漏报零误报。
import { getCollection } from 'astro:content';
import { COLLECTIONS, SERIES } from '../consts';

export async function GET() {
	const workItems = (
		await Promise.all(
			COLLECTIONS.map(async (c) => {
				const entries = await getCollection(c.name, ({ data }) => !data.draft);
				return entries.map((e) => ({
					title: e.data.title,
					url: `/${c.name}/${e.id}/`,
					category: c.label,
					// 悬停预览用：标题命中时展示文章简介
					description: e.data.description,
				}));
			})
		)
	).flat();

	const seriesItems = SERIES.map((s) => ({
		title: `${s.title}（专题总览）`,
		url: `/series/${s.id}/`,
		category: '专题',
		description: s.description,
	}));

	return new Response(JSON.stringify({ items: [...seriesItems, ...workItems] }), {
		headers: { 'Content-Type': 'application/json' },
	});
}
