// remark 插件：在 rehype-katex 之前将 \qty{数值}{单位} 中的科学计数法与复合单位转为标准 LaTeX，
// 使 \qty{1.602e-19}{C} 渲染为 1.602 × 10⁻¹⁹ C，\qty{6.626e-34}{J.s} 渲染为 6.626 × 10⁻³⁴ J·s。
// 注意：remark-math v6 在解析阶段同时写入 node.value 与 node.data.hChildren，两者必须同步更新。

export function remarkSiunitx() {
	return (tree) => {
		walk(tree);
	};
}

function walk(node) {
	if (!node || typeof node !== 'object') return;
	if ((node.type === 'math' || node.type === 'inlineMath') && typeof node.value === 'string') {
		if (node.value.includes('\\qty')) {
			const next = transformQty(node.value);
			node.value = next;
			if (node.data && Array.isArray(node.data.hChildren)) {
				for (const child of node.data.hChildren) {
					if (child && child.type === 'text' && typeof child.value === 'string' && child.value.includes('\\qty')) {
						child.value = transformQty(child.value);
					}
				}
			}
		}
	}
	for (const child of node.children ?? []) walk(child);
}

function readBraceGroup(str, start) {
	let i = start;
	while (i < str.length && /\s/.test(str[i])) i++;
	if (str[i] !== '{') return null;
	let depth = 0;
	const contentStart = i + 1;
	for (; i < str.length; i++) {
		const ch = str[i];
		if (ch === '\\') {
			i++;
			continue;
		}
		if (ch === '{') depth++;
		else if (ch === '}') {
			depth--;
			if (depth === 0) {
				return { content: str.slice(contentStart, i), nextIndex: i + 1 };
			}
		}
	}
	return null;
}

function formatNumber(raw) {
	const s = raw.trim();
	// 1.602e-19 / 6.626E+23
	const sci = s.match(/^([+-]?\d+(?:\.\d+)?)\s*[eE]\s*([+-]?\d+)$/);
	if (sci) {
		const exp = sci[2].replace(/^\+/, '');
		return `${sci[1]} \\times 10^{${exp}}`;
	}
	// 纯数量级 e-19
	const bare = s.match(/^[eE]\s*([+-]?\d+)$/);
	if (bare) {
		const exp = bare[1].replace(/^\+/, '');
		return `10^{${exp}}`;
	}
	return s;
}

function formatUnit(raw) {
	// 将复合单位中的点乘缩写（如 J.s、N.m）转为 \cdot
	const unit = raw.trim().replace(/([A-Za-z0-9}])\.([A-Za-z\\])/g, '$1\\cdot $2');
	return `\\mathrm{${unit}}`;
}

function transformQty(tex) {
	let out = '';
	let i = 0;
	while (i < tex.length) {
		const idx = tex.indexOf('\\qty', i);
		if (idx === -1) {
			out += tex.slice(i);
			break;
		}
		const afterCmd = idx + 4;
		if (afterCmd < tex.length && /[A-Za-z]/.test(tex[afterCmd])) {
			out += tex.slice(i, afterCmd);
			i = afterCmd;
			continue;
		}
		const numGroup = readBraceGroup(tex, afterCmd);
		const unitGroup = numGroup ? readBraceGroup(tex, numGroup.nextIndex) : null;
		if (!numGroup || !unitGroup) {
			out += tex.slice(i, afterCmd);
			i = afterCmd;
			continue;
		}
		out += tex.slice(i, idx);
		out += `${formatNumber(numGroup.content)}\\,${formatUnit(unitGroup.content)}`;
		i = unitGroup.nextIndex;
	}
	return out;
}
