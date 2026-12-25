// @ts-check

import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import { defineConfig } from 'astro/config';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import remarkDirective from 'remark-directive';
import { katexMacros } from './src/lib/katex-macros.mjs';
import { remarkContainers } from './src/lib/remark-containers.mjs';
import { remarkSiunitx } from './src/lib/remark-siunitx.mjs';

// https://astro.build/config
export default defineConfig({
	site: 'https://eurekian.github.io',
	// 旧网址跳转（静态模式生成 meta-refresh 页）：两篇 LaTeX 工具文从数学移入代码
	redirects: {
		'/math/latex-cheatsheet-web': '/code/latex-cheatsheet-web/',
		'/math/latex-mathnotes-template': '/code/latex-mathnotes-template/',
	},
	integrations: [mdx(), sitemap()],
	markdown: {
		remarkPlugins: [remarkMath, remarkSiunitx, remarkDirective, remarkContainers],
		rehypePlugins: [
			[
				rehypeKatex,
				{
					macros: katexMacros,
					// 对非标准写法降级为警告而不是构建失败；真正的语法错误仍会报错拦截
					strict: false,
				},
			],
		],
		shikiConfig: {
			// 双主题：只输出 CSS 变量（不写字面内联色），深浅色由样式表随站点主题切换（见 global.css）
			// defaultColor 必须为 false：否则 Shiki 会把浅色写进内联 color，
			// 内联样式优先级高于样式表，夜间模式的颜色切换将永远失效。
			themes: {
				light: 'github-light',
				dark: 'github-dark',
			},
			defaultColor: false,
		},
	},
	// 字体：改用系统中文字体栈（宋体标题 + 苹方/思源黑体正文），见 src/styles/global.css；
	// 原 Atkinson 英文字体的斜杠 0 与中文日期混排不协调，已移除。
});
