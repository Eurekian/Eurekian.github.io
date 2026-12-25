// Place any global data in this file.
// You can import this data from anywhere in your site by using the `import` keyword.

export const SITE_TITLE = 'Eurekian的博客';
export const SITE_DESCRIPTION = '数学 · 物理 · 计算 · 文章：Eurekian 的个人作品站';

// 主 GitHub 主页（作品未单独配置 githubUrl 时，Star 引导指向这里）
export const GITHUB_HOME = 'https://github.com/Eurekian';

// 版权协议（全站统一）
export const LICENSE = {
	name: 'CC BY-NC-SA 4.0',
	full: '知识共享 署名-非商业性使用-相同方式共享 4.0 国际许可协议',
	url: 'https://creativecommons.org/licenses/by-nc-sa/4.0/deed.zh-hans',
};

// 四类作品集合的展示元数据：导航、首页分类卡、列表页共用
// seal：分类朱印字（卡片与首页徽记）
export const COLLECTIONS = [
	{
		name: 'math',
		label: '数学',
		seal: '数',
		description: '数学笔记、定理与证明',
	},
	{
		name: 'physics',
		label: '物理',
		seal: '理',
		description: '物理学习笔记与计算物理项目',
	},
	{
		name: 'code',
		label: '代码',
		seal: '码',
		description: '代码作品、脚本与工具、LaTeX 模板',
	},
	{
		name: 'essays',
		label: '文章',
		seal: '文',
		description: '个人文章与讲解',
	},
] as const;

export type CollectionName = (typeof COLLECTIONS)[number]['name'];

export const SEAL_BY_LABEL: Record<string, string> = Object.fromEntries(
	COLLECTIONS.map((c) => [c.label, c.seal])
);
