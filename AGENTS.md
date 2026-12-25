# AGENTS.md — Eurekian.github.io 协作与架构约定

本仓库为基于 **Astro 7 + KaTeX + Pagefind + Sveltia CMS** 的纯静态个人数理作品站（部署于 GitHub Pages）。每次新会话开始开发前，请先遵循以下约定。

## 1. 开发与构建命令

- 开发预览：`npm run dev`（或后台模式 `astro dev --background`，用 `astro dev stop/status/logs` 管理）
- 完整构建：`npm run build`（串联 `copy-katex` → `copy-admin` → `lint-content` → `astro build` → `pagefind --site dist`）
- 预览构建产物：`npm run preview`
- 修改 remark/rehype 插件后如内容未重新渲染，需先清理缓存 `rm -f node_modules/.astro/data-store.json` 再执行 `npm run build`。

## 2. 视觉与风格基线（「和纸 · 墨韵 · 幻想乡书斋」）

- **核心气质**：极简克制、日本侘寂（余白、细墨线、低饱和）与物哀（轻缓渐隐），融合作者喜爱的东方 Project 水彩元素。
- **昼夜双主题**（定义于 `src/styles/global.css`）：
  - 昼（古明地恋）：和纸底 `#f6f3ec` / 卡片 `#fbf9f4` / 浓墨 `#262421` / 青磁强调 `#4a7065` / 朱印 `#9e4239`；
  - 夜（帕秋莉）：玄墨底 `#141318` / 卡片 `#18161d` / 月白 `#e6e0d6` / 藤紫强调 `#b9a0d2` / 月牙金 `#d6be88`；
  - 字体：宋体标题（`--font-serif`）+ 系统细黑正文（`--font-sans`），不再引入带斜杠 `0` 的 Atkinson 字体。
- **侧边装饰**（`src/layouts/Base.astro`）：
  - 右侧：`public/deco/day-right.webp`（恋）、`night-right-v5.webp`（帕秋莉）；左侧：`day-left-wabi.svg`、`night-left-wabi.svg`。
  - 必须严格用 `calc((100vw - 58em) / 2 - ...)` 约束在版心外留白内，禁止与正文/卡片重叠；`<1280px` 自动隐藏，顶栏 `[data-deco-toggle]` 控制 `html[data-deco="on"|"off"]`。

## 3. 工程红线与必须遵守的约束

1. **严格 CSP**：`src/components/BaseHead.astro` 声明了无 `unsafe-inline` 脚本的严格 CSP（`script-src 'self' 'wasm-unsafe-eval'`）。**所有前端交互脚本必须放在 `public/*.js` 中通过 `<script is:inline src="/xxx.js">` 外部引入**，禁止写内联 `<script>` 逻辑。
2. **Sveltia CMS 同步**：修改 `src/content.config.ts` 的字段 schema 时，必须同步更新 `public/admin/config.yml`，且可选字段需继续使用 `emptyToUndef` 兼容后台保存的空字符串。
3. **KaTeX 与内容自检**：
   - 全局宏定义于 `src/lib/katex-macros.mjs`；`\qty{数值}{单位}` 科学计数法与点乘单位由 `src/lib/remark-siunitx.mjs` 在构建期转换（需同步更新 `node.value` 与 `node.data.hChildren`）。
   - `scripts/lint-content.mjs` 会在构建前拦截富文本破坏特征；修改或新增 Markdown 后必须确保 `npm run build` 全绿通过。
4. **版权与 Star 引导**：
   - 全站作品默认以 **CC BY-NC-SA 4.0（署名-非商业-相同方式共享）** 发布，强调「仅限学习交流，严禁任何形式商用」（见 `src/consts.ts`、`src/layouts/Work.astro`、`src/components/Footer.astro`、`src/pages/about.astro`）。
   - 作品页顶部与文末包含温和的 GitHub Star 引导，优先指向文章的 `githubUrl`，缺省指向 `GITHUB_HOME`。
5. **公开仓库安全**：本仓库为 Public 仓库，**严禁提交任何个人隐私（真实姓名、学号、真实邮箱、本机路径）、PAT 令牌、第三方受版权保护的原版讲义/题目原文**。

## 4. 关键文件索引

- `src/consts.ts`：站点标题、分类与朱印徽记（`COLLECTIONS`）、版权协议与 `GITHUB_HOME`
- `src/content.config.ts`：作品集合与站点资料 schema
- `src/styles/global.css`：全站颜色变量、排版、定理框、代码块、列表页通用样式
- `src/layouts/Base.astro` & `src/layouts/Work.astro`：全站框架、阅读进度条、装饰控制、文章详情页（含版权卡与 Star 卡）
- `src/components/Header.astro` & `SearchDialog.astro`：响应式抽屉顶栏（手机图标需保持 `44×44px`）、站内搜索弹窗（CSS 作用域须限定在 `#search-*` 内）
- `public/theme.js` / `enhance.js` / `toc.js` / `search.js` / `filter.js`：前端交互外部脚本

## 5. 文档参考

- [Astro Documentation](https://docs.astro.build)
