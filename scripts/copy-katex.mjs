// 把 KaTeX 的样式与字体从 rehype-katex 实际使用的 katex 包复制到 public/katex/（自托管，避免第三方 CDN）。
// 由 package.json 的 prebuild/predev 钩子调用；从 rehype-katex 解析依赖可避免顶层 katex 与
// rehype-katex 内置 katex 版本不一致导致的类名不匹配（如 0.18 的 .katex-base vs 0.16 的 .base）。
import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const rehypeEntry = fileURLToPath(import.meta.resolve('rehype-katex'));
const rehypeRequire = createRequire(rehypeEntry);
const katexPkgPath = rehypeRequire.resolve('katex/package.json');
const katexDist = join(dirname(katexPkgPath), 'dist');

rmSync('public/katex', { recursive: true, force: true });
mkdirSync('public/katex', { recursive: true });
cpSync(join(katexDist, 'katex.min.css'), 'public/katex/katex.min.css');
cpSync(join(katexDist, 'fonts'), 'public/katex/fonts', { recursive: true });
console.log('katex assets copied to public/katex/');
