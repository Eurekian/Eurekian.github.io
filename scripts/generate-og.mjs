// 为每篇已发布作品与专题总览页生成专属 1200×630「和纸 · 墨韵」OG 分享卡片（依赖 sharp）。
// 用法：npm run gen:og
// 注：依赖本机中文字体（macOS Songti SC / PingFang SC 或 Linux Noto Serif/Sans CJK）。
//     无中文字体环境（如默认 GitHub Actions Ubuntu）自动跳过，避免覆写已提交卡片为缺字方块。
import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';

const ROOT = resolve(process.cwd());
const CONTENT_ROOT = join(ROOT, 'src/content');
const OUT_ROOT = join(ROOT, 'public/og');

const COLLECTIONS = [
	{ name: 'math', label: '数学', seal: '数' },
	{ name: 'physics', label: '物理', seal: '理' },
	{ name: 'code', label: '代码', seal: '码' },
	{ name: 'essays', label: '文章', seal: '文' },
];

// 与 src/consts.ts 保持一致的专题信息（轻量解析避免引入 TS 编译依赖）
const SERIES_LIST = [
	{
		id: 'quantum-computational-physics',
		collectionLabel: '物理',
		title: '量子物理计算方法',
		seal: '量',
		description: '从严格对角化、Lanczos、DMRG/MPS/PEPS/TRG 到经典与量子蒙特卡罗，13 讲系统梳理量子多体数值计算',
		totalCount: 13,
	},
];
const SERIES_BY_ID = Object.fromEntries(SERIES_LIST.map((s) => [s.id, s]));

function hasCjkFont() {
	if (process.platform === 'darwin') {
		return (
			existsSync('/System/Library/Fonts/Supplemental/Songti.ttc') ||
			existsSync('/System/Library/Fonts/Hiragino Sans GB.ttc') ||
			existsSync('/System/Library/Fonts/STHeiti Light.ttc')
		);
	}
	try {
		const out = execFileSync('fc-list', [':lang=zh', 'family'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
		return out.trim().length > 0;
	} catch {
		return false;
	}
}

function escapeXml(str) {
	return String(str)
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&apos;');
}

// 粗略估算字符排版宽（CJK 全角计 1.0，ASCII/数字/半角计 0.56）
function charWidth(ch) {
	const code = ch.codePointAt(0) ?? 0;
	if (code >= 0x2e80 && code <= 0x9fff) return 1.0;
	if (code >= 0xf900 && code <= 0xfaff) return 1.0;
	if (code >= 0xff00 && code <= 0xffef) return 1.0;
	if (code === 0x2013 || code === 0x2014) return 0.75;
	if (ch === ' ') return 0.32;
	if (/[A-ZWM]/.test(ch)) return 0.66;
	if (/[il1.,:;!|']/.test(ch)) return 0.34;
	return 0.54;
}

function wrapText(text, maxUnits, maxLines) {
	const clean = String(text).replace(/\s+/g, ' ').trim();
	const chars = Array.from(clean);
	const lines = [];
	let cur = '';
	let units = 0;

	for (let i = 0; i < chars.length; i++) {
		const ch = chars[i];
		const w = charWidth(ch);
		if (units + w > maxUnits && cur.length > 0) {
			// 尽量避免在英文单词中间硬拆
			if (/[A-Za-z0-9]/.test(ch) && /[A-Za-z0-9]/.test(cur[cur.length - 1])) {
				const lastBreak = Math.max(cur.lastIndexOf(' '), cur.lastIndexOf('–'), cur.lastIndexOf('-'));
				if (lastBreak > cur.length * 0.45) {
					lines.push(cur.slice(0, lastBreak).trimEnd());
					cur = cur.slice(lastBreak + 1) + ch;
					units = Array.from(cur).reduce((s, c) => s + charWidth(c), 0);
					if (lines.length === maxLines) break;
					continue;
				}
			}
			lines.push(cur.trimEnd());
			cur = ch === ' ' ? '' : ch;
			units = ch === ' ' ? 0 : w;
			if (lines.length === maxLines) break;
		} else {
			cur += ch;
			units += w;
		}
	}
	if (lines.length < maxLines && cur.trim().length > 0) {
		lines.push(cur.trim());
	}

	// 若仍有截断，末行补省略号
	const joinedLen = lines.join('').replace(/\s+/g, '').length;
	const origLen = clean.replace(/\s+/g, '').length;
	if (joinedLen < origLen && lines.length > 0) {
		let last = lines[lines.length - 1];
		while (Array.from(last).reduce((s, c) => s + charWidth(c), 0) > maxUnits - 1.2 && last.length > 1) {
			last = last.slice(0, -1);
		}
		lines[lines.length - 1] = last.trimEnd() + '…';
	}
	return lines;
}

function parseFrontmatter(md) {
	const m = md.match(/^---\r?\n([\s\S]*?)\r?\n---/);
	if (!m) return null;
	const raw = m[1];
	const getScalar = (key) => {
		const re = new RegExp(`^${key}:\\s*(.+)$`, 'm');
		const hit = raw.match(re);
		if (!hit) return undefined;
		return hit[1].trim().replace(/^['"]|['"]$/g, '');
	};
	return {
		title: getScalar('title') ?? '',
		description: getScalar('description') ?? '',
		series: getScalar('series'),
		seriesOrder: getScalar('seriesOrder') ? Number(getScalar('seriesOrder')) : undefined,
		draft: getScalar('draft') === 'true',
	};
}

function buildSvg({ seal, kicker, title, description, badge }) {
	const titleLen = Array.from(title).reduce((s, c) => s + charWidth(c), 0);
	const titleSize = titleLen > 24 ? 44 : titleLen > 16 ? 48 : 54;
	const titleMaxUnits = titleSize === 44 ? 15.8 : titleSize === 48 ? 14.5 : 13.0;
	const titleLines = wrapText(title, titleMaxUnits, 2);
	const titleLineHeight = Math.round(titleSize * 1.32);

	const titleStartY = badge ? (titleLines.length === 1 ? 278 : 264) : titleLines.length === 1 ? 268 : 244;
	const dividerY = titleStartY + (titleLines.length - 1) * titleLineHeight + 44;
	const descLines = wrapText(description, 26.5, 2);
	const descStartY = dividerY + 44;

	const serifFont = "'Songti SC', 'STSong', 'Noto Serif CJK SC', 'Source Han Serif SC', serif";
	const sansFont = "'Hiragino Sans GB', 'PingFang SC', 'Noto Sans CJK SC', 'STHeiti', sans-serif";

	return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <radialGradient id="glow1" cx="85%" cy="18%" r="44%">
      <stop offset="0%" stop-color="#c9bfd4" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="#f6f3ec" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glow2" cx="92%" cy="84%" r="46%">
      <stop offset="0%" stop-color="#b4c8be" stop-opacity="0.30"/>
      <stop offset="100%" stop-color="#f6f3ec" stop-opacity="0"/>
    </radialGradient>
  </defs>

  <!-- 和纸底色与水彩淡晕 -->
  <rect width="1200" height="630" fill="#f6f3ec"/>
  <rect width="1200" height="630" fill="url(#glow1)"/>
  <rect width="1200" height="630" fill="url(#glow2)"/>

  <!-- 细墨双边框 -->
  <rect x="44" y="44" width="1112" height="542" rx="4" fill="none" stroke="#d9d1c3" stroke-width="1.5"/>
  <rect x="52" y="52" width="1096" height="526" rx="2" fill="none" stroke="#e7e0d3" stroke-width="1"/>

  <!-- 右侧和风书斋几何花月纹（与主 OG 卡呼应，严格位于右侧留白） -->
  <g transform="translate(945, 315)" opacity="0.88">
    <circle cx="0" cy="0" r="168" fill="none" stroke="#cfc6b7" stroke-width="1.2" stroke-dasharray="4 6"/>
    <circle cx="0" cy="0" r="118" fill="none" stroke="#c8c2b6" stroke-width="1"/>
    <ellipse cx="0" cy="0" rx="188" ry="62" transform="rotate(-14)" fill="none" stroke="#b9b0c2" stroke-width="1.2"/>
    <!-- 弯月 -->
    <path d="M 10 -128 A 56 56 0 1 0 10 -32 A 42 42 0 1 1 10 -128 Z" fill="#d9c087" opacity="0.82"/>
    <!-- 花茎与叶 -->
    <path d="M -88 188 Q -28 60 36 -18" fill="none" stroke="#6d867e" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M -28 68 C -62 56 -96 34 -106 6 C -76 8 -46 28 -28 68 Z" fill="#9fb7ac" opacity="0.65"/>
    <path d="M -18 42 C 18 28 54 16 74 26 C 52 50 18 56 -18 42 Z" fill="#9fb7ac" opacity="0.55"/>
    <!-- 淡青水彩花瓣 -->
    <g transform="translate(36, -18)" opacity="0.72">
      <ellipse cx="0" cy="-14" rx="18" ry="22" fill="#829cb3"/>
      <ellipse cx="18" cy="4" rx="22" ry="16" fill="#708ca6"/>
      <ellipse cx="-16" cy="8" rx="20" ry="15" fill="#8ea7bc"/>
      <ellipse cx="2" cy="18" rx="16" ry="18" fill="#9eb4c6"/>
      <circle cx="0" cy="2" r="7" fill="#c9d5df"/>
    </g>
  </g>

  <!-- 左上角朱印徽记 + 分类/专题信息 -->
  <g transform="translate(106, 108)">
    <rect x="0" y="0" width="54" height="54" rx="8" fill="#9e4239"/>
    <rect x="4" y="4" width="46" height="46" rx="5" fill="none" stroke="#f6f3ec" stroke-opacity="0.78" stroke-width="1.8"/>
    <text x="27" y="38" text-anchor="middle" font-family="${serifFont}" font-size="30" font-weight="700" fill="#f6f3ec">${escapeXml(seal)}</text>
    <text x="74" y="36" font-family="${sansFont}" font-size="24" letter-spacing="1.5" fill="#4a7065">${escapeXml(kicker)}</text>
  </g>

  ${
		badge
			? `<g transform="translate(106, 178)">
    <rect x="0" y="0" width="${Math.max(150, Math.round(Array.from(badge).reduce((s, c) => s + charWidth(c), 0) * 20.5 + 44))}" height="34" rx="4" fill="#4a7065" fill-opacity="0.11"/>
    <text x="18" y="23" font-family="${sansFont}" font-size="18" letter-spacing="0.8" fill="#3a5a51">${escapeXml(badge)}</text>
  </g>`
			: ''
	}

  <!-- 主标题 -->
  <g font-family="${serifFont}" font-size="${titleSize}" font-weight="700" fill="#262421" letter-spacing="1">
    ${titleLines
			.map((line, i) => `<text x="106" y="${titleStartY + i * titleLineHeight}">${escapeXml(line)}</text>`)
			.join('\n    ')}
  </g>

  <!-- 细墨分割线 -->
  <line x1="106" y1="${dividerY}" x2="510" y2="${dividerY}" stroke="#d5cdbf" stroke-width="1.6"/>

  <!-- 摘要简介 -->
  <g font-family="${sansFont}" font-size="23" fill="#6b665d" letter-spacing="0.4">
    ${descLines
			.map((line, i) => `<text x="106" y="${descStartY + i * 38}">${escapeXml(line)}</text>`)
			.join('\n    ')}
  </g>

  <!-- 底部署名与协议 -->
  <text x="106" y="528" font-family="${sansFont}" font-size="20" fill="#8b8478" letter-spacing="0.6">eurekian.github.io  ·  Eurekian的博客  ·  CC BY-NC-SA 4.0（仅限学习交流）</text>
</svg>`;
}

async function writeCard(outPath, opts) {
	mkdirSync(dirname(outPath), { recursive: true });
	const svg = buildSvg(opts);
	await sharp(Buffer.from(svg), { density: 144 })
		.resize(1200, 630)
		.png({ compressionLevel: 9 })
		.toFile(outPath);
}

async function main() {
	if (!hasCjkFont()) {
		console.log('[gen:og] 未检测到系统中文字体，跳过重新生成（沿用已提交的 public/og/ 卡片）。');
		return;
	}

	let count = 0;

	// 1. 生成每篇已发布文章的专属 OG 卡片
	for (const col of COLLECTIONS) {
		const dir = join(CONTENT_ROOT, col.name);
		if (!existsSync(dir)) continue;
		for (const file of readdirSync(dir).sort()) {
			if (!file.endsWith('.md') && !file.endsWith('.mdx')) continue;
			const fm = parseFrontmatter(readFileSync(join(dir, file), 'utf8'));
			if (!fm || fm.draft || !fm.title) continue;
			const slug = file.replace(/\.(md|mdx)$/, '');
			const seriesMeta = fm.series ? SERIES_BY_ID[fm.series] : undefined;
			const lectureNo = fm.seriesOrder ? `第 ${String(fm.seriesOrder).padStart(2, '0')} 讲` : '';
			const kicker = seriesMeta ? `${col.label}专题 · ${seriesMeta.title}` : `${col.label} · 作品笔记`;
			const badge = lectureNo ? `${lectureNo} / 共 ${seriesMeta?.totalCount ?? ''} 讲` : '';
			const outPath = join(OUT_ROOT, col.name, `${slug}.png`);
			await writeCard(outPath, {
				seal: col.seal,
				kicker,
				badge,
				title: fm.title,
				description: fm.description,
			});
			count++;
		}
	}

	// 2. 生成专题总览页专属 OG 卡片
	for (const s of SERIES_LIST) {
		const outPath = join(OUT_ROOT, 'series', `${s.id}.png`);
		await writeCard(outPath, {
			seal: s.seal,
			kicker: `${s.collectionLabel}专题 · 共 ${s.totalCount} 讲完结`,
			badge: '系统学习笔记 · 源码与数值实验',
			title: s.title,
			description: s.description,
		});
		count++;
	}

	console.log(`[gen:og] 已生成 ${count} 张专属和纸 OG 分享卡片（输出至 public/og/）。`);
}

main().catch((err) => {
	console.error('[gen:og] 生成失败：', err);
	process.exit(1);
});
