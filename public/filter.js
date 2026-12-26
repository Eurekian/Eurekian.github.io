// 列表页标签筛选与高频折叠展开（纯客户端，外部脚本，兼容严格 CSP）
(function () {
	'use strict';

	function ready(fn) {
		if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn);
		else fn();
	}

	function parseTags(raw) {
		if (!raw) return [];
		if (raw.charAt(0) === '[') {
			try {
				var arr = JSON.parse(raw);
				return Array.isArray(arr) ? arr : [];
			} catch (e) {
				/* fallback below */
			}
		}
		return raw.split(' ').filter(Boolean);
	}

	ready(function () {
		var group = document.querySelector('.tag-filter');
		var cards = document.querySelectorAll('#work-list .card');
		if (!group || cards.length === 0) return;

		group.addEventListener('click', function (e) {
			var expandBtn = e.target && e.target.closest ? e.target.closest('button[data-tag-expand]') : null;
			if (expandBtn) {
				var expanded = group.classList.toggle('is-expanded');
				expandBtn.setAttribute('aria-expanded', expanded ? 'true' : 'false');
				var count = expandBtn.getAttribute('data-more-count') || '';
				expandBtn.textContent = expanded ? '收起标签' : '展开全部 (+' + count + ')';
				return;
			}

			var btn = e.target && e.target.closest ? e.target.closest('button[data-tag]') : null;
			if (!btn) return;
			var tag = btn.dataset.tag;
			if (!tag) return;
			group.querySelectorAll('button[data-tag]').forEach(function (b) {
				var active = b === btn;
				b.classList.toggle('active', active);
				b.setAttribute('aria-pressed', active ? 'true' : 'false');
			});
			cards.forEach(function (card) {
				var tags = parseTags(card.getAttribute('data-tags'));
				card.style.display = tag === 'all' || tags.indexOf(tag) !== -1 ? '' : 'none';
			});
		});
	});
})();
