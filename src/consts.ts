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

export interface SeriesLecturePlan {
	order: number;
	title: string;
	subtitle: string;
	repoDir: string;
}

export interface SeriesMeta {
	id: string;
	collection: CollectionName;
	title: string;
	seal: string;
	description: string;
	longDescription: string;
	githubRepo: string;
	syllabus: readonly SeriesLecturePlan[];
}

// 专题系列元数据：用于专题总览页、首页与分类页专题入口、文章详情页讲次串联
export const SERIES: readonly SeriesMeta[] = [
	{
		id: 'quantum-computational-physics',
		collection: 'physics',
		title: '量子物理计算方法',
		seal: '量',
		description: '从严格对角化、Lanczos、DMRG/MPS/PEPS/TRG 到经典与量子蒙特卡罗，13 讲系统梳理量子多体数值计算',
		longDescription:
			'本专题收录量子多体数值计算方法的 13 讲个人学习笔记与数值实验：涵盖严格对角化与对称性分块、Lanczos 谱函数、传统 DMRG 与变分 MPS、iTEBD / PEPS / TRG 张量网络，以及 Metropolis、SSE 与 DQMC 蒙特卡罗方法。本站专注原理推导、结果图与物理解读，完整脱敏源码与单元测试托管于独立代码仓库。',
		githubRepo: 'https://github.com/Eurekian/quantum-computational-physics',
		syllabus: [
			{
				order: 1,
				title: '三格点开链 Heisenberg 模型',
				subtitle: '直积算符构造、严格对角化与总自旋守恒验证',
				repoDir: '01-spin-chain-ed',
			},
			{
				order: 2,
				title: '2×3 梯子扩展 Hubbard 模型精确对角化',
				subtitle: '12 位比特编码、Jordan–Wigner 符号与 U(1)×U(1) 粒子数分块',
				repoDir: '02-hubbard-ladder-ed',
			},
			{
				order: 3,
				title: 'Hubbard 环上的 Lanczos 方法与单粒子谱函数',
				subtitle: '环上边界相位、全重正交 Lanczos、连分数态密度与 Mott 能隙',
				repoDir: '03-hubbard-ring-lanczos',
			},
			{
				order: 4,
				title: 'J₁–J₂ XXZ 环的平移对称性与动量分块',
				subtitle: '动量投影分块、色散关系 E(k)、磁化曲线与结构因子',
				repoDir: '04-xxz-momentum-ed',
			},
			{
				order: 5,
				title: '开边界 J₁–J₂ XXZ 链的传统 DMRG',
				subtitle: '超块构造、约化密度矩阵 Schmidt 截断、有限体系扫描与纠缠熵',
				repoDir: '05-dmrg-xxz-chain',
			},
			{
				order: 6,
				title: 'J₁–J₂ XXZ 链的 MPO 与 MPS',
				subtitle: '有限状态机构造 MPO、压缩截断、纠缠谱与 AKLT 解析态检验',
				repoDir: '06-mpo-mps-xxz',
			},
			{
				order: 7,
				title: '三体相互作用自旋链的变分 MPS',
				subtitle: '最小键维三体 MPO、左右环境递推与单/双格点变分扫描',
				repoDir: '07-variational-mps',
			},
			{
				order: 8,
				title: '无限自旋链的虚时演化块抽取（iTEBD）',
				subtitle: '无限 MPS 正则表示、Trotter 演化门、规范不变关联长度与相变扫描',
				repoDir: '08-itebd-infinite-chain',
			},
			{
				order: 9,
				title: '二维 Toric Code 的 PEPS、任意子激发与拓扑纠缠熵',
				subtitle: '3×3 精确 PEPS 收缩、四重拓扑简并、任意子对激发与 γ = ln 2 提取',
				repoDir: '09-peps-toric-code',
			},
			{
				order: 10,
				title: '张量重整化群（TRG）求解二维 Ising 与 CFT 数据',
				subtitle: '简并保护 SVD 截断、自由能对拍 Onsager 精确解与中心荷 / 标度维数提取',
				repoDir: '10-trg-ising-cft',
			},
			{
				order: 11,
				title: '二维经典 Ising 模型的 Metropolis 蒙特卡罗与有限尺寸标度',
				subtitle: '五级精确校检、Sokal 自关联与分箱误差、Binder 交点与数据塌缩',
				repoDir: '11-ising-monte-carlo',
			},
			{
				order: 12,
				title: '随机级数展开（SSE）量子蒙特卡罗模拟 Heisenberg 模型',
				subtitle: 'C++17 内核与算子环更新、一维链与二维方格热力学与静态结构因子',
				repoDir: '12-sse-heisenberg',
			},
			{
				order: 13,
				title: '行列式量子蒙特卡罗（DQMC）与费米子负符号问题',
				subtitle: 'Hubbard–Stratonovich 变换、快速更新、化学势扫描与吸引模型对照',
				repoDir: '13-dqmc-sign-problem',
			},
		],
	},
] as const;

export const SERIES_BY_ID: Record<string, SeriesMeta> = Object.fromEntries(
	SERIES.map((s) => [s.id, s])
);

export function getSeriesByCollection(collection: CollectionName): SeriesMeta[] {
	return SERIES.filter((s) => s.collection === collection);
}

export function formatLectureNo(order: number): string {
	return `第 ${String(order).padStart(2, '0')} 讲`;
}
