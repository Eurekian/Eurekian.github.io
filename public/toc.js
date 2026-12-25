// 作品详情页目录侧栏 + 滚动跟随高亮（ScrollSpy）（外部脚本，兼容严格 CSP）
(function () {
	'use strict';

	function ready(fn) {
		if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn);
		else fn();
	}

	ready(function () {
		var content = document.getElementById('content');
		var toc = document.getElementById('toc');
		var aside = document.querySelector('.toc');
		var mobileDetails = document.querySelector('.toc-mobile');
		if (!content || !toc || !aside) return;

		var headings = Array.prototype.slice.call(content.querySelectorAll('h2, h3'));
		if (headings.length === 0) {
			aside.setAttribute('hidden', '');
			if (mobileDetails) mobileDetails.setAttribute('hidden', '');
			return;
		}

		// 提取标题纯文本：剔除 KaTeX 隐藏的 .katex-mathml（含 MathML 与原始 TeX annotation），
		// 避免目录中出现同一公式重复三次的乱象。
		function cleanHeadingText(el) {
			var clone = el.cloneNode(true);
			clone.querySelectorAll('.katex-mathml').forEach(function (node) {
				node.remove();
			});
			return (clone.textContent || '').replace(/\s+/g, ' ').trim();
		}

		var usedIds = {};
		headings.forEach(function (h) {
			if (!h.id) {
				var base = cleanHeadingText(h).replace(/\s+/g, '-').slice(0, 40) || 'section';
				var id = base;
				var n = 1;
				while (usedIds[id]) id = base + '-' + n++;
				usedIds[id] = true;
				h.id = encodeURIComponent(id);
			} else {
				usedIds[h.id] = true;
			}
		});

		var linkById = {};
		var tocLinks = [];
		headings.forEach(function (h) {
			var a = document.createElement('a');
			a.href = '#' + h.id;
			a.textContent = cleanHeadingText(h);
			if (h.tagName === 'H3') a.className = 'sub';
			toc.appendChild(a);
			linkById[h.id] = a;
			tocLinks.push(a);
		});

		// 窄屏折叠目录（#toc-mobile）：同步填充，并在点击目录项后自动折叠
		var tocMobile = document.getElementById('toc-mobile');
		if (tocMobile) {
			tocMobile.innerHTML = toc.innerHTML;
			tocMobile.addEventListener('click', function (e) {
				if (e.target && e.target.closest && e.target.closest('a') && mobileDetails) {
					mobileDetails.removeAttribute('open');
				}
			});
		}

		// 桌面端目录滚动跟随高亮（ScrollSpy）
		var ticking = false;
		function updateActive() {
			ticking = false;
			var threshold = Math.min(180, window.innerHeight * 0.28);
			var current = headings[0];
			for (var i = 0; i < headings.length; i++) {
				if (headings[i].getBoundingClientRect().top <= threshold) {
					current = headings[i];
				} else {
					break;
				}
			}
			tocLinks.forEach(function (a) {
				a.classList.remove('current');
			});
			if (current && linkById[current.id]) {
				linkById[current.id].classList.add('current');
			}
		}

		window.addEventListener(
			'scroll',
			function () {
				if (!ticking) {
					ticking = true;
					requestAnimationFrame(updateActive);
				}
			},
			{ passive: true }
		);
		updateActive();
	});
})();
