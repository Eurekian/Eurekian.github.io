// 站内搜索：三种模式
//   标题 — /titles.json 客户端子串匹配（精确，零漏报零误报）
//   正文 — Pagefind 本地索引（中文按分词匹配，建议搜词组）
//   全部 — 标题命中在前 + 正文命中去重合并
// 结果渲染：每条一行 = [分类徽标] 标题（命中处高亮）；悬停/聚焦时行右侧浮出内容预览。
(function () {
	'use strict';

	var MODES = ['all', 'title', 'body'];
	var mode = 'all';
	var pagefind = null;
	var pagefindPromise = null;
	var titlesCache = null;
	var titlesPromise = null;
	var debounceTimer = undefined;
	var searchSeq = 0;
	var currentItems = [];

	function ready(fn) {
		if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn);
		else fn();
	}

	ready(function () {
		var backdrop = document.getElementById('search-backdrop');
		var dialog = document.getElementById('search-dialog');
		var input = document.getElementById('search-input');
		var statusEl = document.getElementById('search-status');
		var resultsEl = document.getElementById('search-results');
		var modeBar = document.getElementById('search-modes');
		if (!backdrop || !dialog || !input || !modeBar) return;

		function open() {
			backdrop.hidden = false;
			dialog.hidden = false;
			input.focus();
			input.select();
		}
		function close() {
			backdrop.hidden = true;
			dialog.hidden = true;
			hidePopover();
		}

		/* ---------- 数据源（共享并发加载 Promise，避免快速输入丢失结果） ---------- */

		function ensurePagefind() {
			if (pagefind) return Promise.resolve(pagefind);
			if (pagefindPromise) return pagefindPromise;
			pagefindPromise = import('/pagefind/pagefind.js')
				.then(function (m) {
					pagefind = m;
					return m;
				})
				.catch(function () {
					pagefindPromise = null;
					return null;
				});
			return pagefindPromise;
		}

		function ensureTitles() {
			if (titlesCache) return Promise.resolve(titlesCache);
			if (titlesPromise) return titlesPromise;
			titlesPromise = fetch('/titles.json')
				.then(function (r) {
					if (!r.ok) throw new Error('HTTP ' + r.status);
					return r.json();
				})
				.then(function (d) {
					titlesCache = d.items || [];
					return titlesCache;
				})
				.catch(function () {
					titlesPromise = null;
					return null;
				});
			return titlesPromise;
		}

		/* ---------- 两种检索 ---------- */

		function searchTitleMode(q) {
			return ensureTitles().then(function (items) {
				if (!items) return { items: [], error: '标题索引加载失败，请刷新重试' };
				var ql = q.toLowerCase();
				return {
					items: items
						.filter(function (i) {
							return i.title.toLowerCase().indexOf(ql) !== -1;
						})
						.map(function (i) {
							return {
								title: i.title,
								url: i.url,
								category: i.category,
								description: i.description || '',
								excerpt: null,
							};
						}),
					error: null,
				};
			});
		}

		function searchBodyMode(q) {
			return ensurePagefind().then(function (pf) {
				if (!pf) return { items: [], error: '正文索引加载失败（本地开发模式需先 npm run build）' };
				return pf.search(q).then(function (res) {
					return Promise.all(
						res.results.slice(0, 8).map(function (r) {
							return r.data().then(function (d) {
								return {
									title: (d.meta && d.meta.title) || '(无标题)',
									url: d.url,
									category: null,
									description: '',
									excerpt: trimExcerpt(d.excerpt || '', q),
								};
							});
						})
					).then(function (items) {
						return { items: items, error: null };
					});
				});
			});
		}

		// 摘要压缩：去掉标签、以命中词附近为中心截 ~50 字
		function trimExcerpt(html, q) {
			var text = html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
			var i = text.toLowerCase().indexOf(q.toLowerCase());
			if (i > 18) text = '…' + text.slice(i - 14);
			if (text.length > 52) text = text.slice(0, 52) + '…';
			return text;
		}

		/* ---------- 渲染 ---------- */

		function escapeHtml(s) {
			return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
		}

		function highlight(title, q) {
			var escaped = escapeHtml(title);
			var i = title.toLowerCase().indexOf(q.toLowerCase());
			if (i === -1) return escaped;
			return (
				escapeHtml(title.slice(0, i)) +
				'<mark>' + escapeHtml(title.slice(i, i + q.length)) + '</mark>' +
				escapeHtml(title.slice(i + q.length))
			);
		}

		function render(items, q, errorMsg) {
			currentItems = items;
			hidePopover();
			if (errorMsg && items.length === 0) {
				statusEl.textContent = errorMsg;
				resultsEl.innerHTML = '';
				return;
			}
			statusEl.textContent = '共 ' + items.length + ' 条结果';
			if (items.length === 0) {
				resultsEl.innerHTML = '<div class="empty">没有匹配的内容。</div>';
				return;
			}
			resultsEl.innerHTML = items
				.map(function (i, idx) {
					var badge = i.category ? '<span class="badge">' + escapeHtml(i.category) + '</span>' : '';
					return (
						'<a class="hit" href="' +
						i.url +
						'" data-idx="' +
						idx +
						'">' +
						badge +
						'<span class="hit-title">' +
						highlight(i.title, q) +
						'</span></a>'
					);
				})
				.join('');
		}

		/* ---------- 悬停浮层（行右侧，fixed 定位挂在 body） ---------- */

		var popover = document.getElementById('search-popover');
		var canHover = window.matchMedia && window.matchMedia('(hover: hover)').matches;

		function showPopover(item, row) {
			if (!popover || !canHover || !item) return;
			var body = '';
			if (item.category) body += '<div class="pop-cat">' + escapeHtml(item.category) + '</div>';
			body += '<div class="pop-title">' + escapeHtml(item.title) + '</div>';
			var text = item.excerpt || item.description || '';
			if (text) body += '<div class="pop-text">' + escapeHtml(text) + '</div>';
			popover.innerHTML = body;
			popover.hidden = false;

			var r = row.getBoundingClientRect();
			var gap = 10;
			var margin = 8;
			var rightSpace = window.innerWidth - margin - (r.right + gap);
			var leftSpace = r.left - gap - margin;
			var pw;
			var left;
			if (rightSpace >= 180) {
				pw = Math.min(320, rightSpace);
				left = r.right + gap;
			} else if (leftSpace >= 180) {
				pw = Math.min(320, leftSpace);
				left = r.left - gap - pw;
			} else {
				pw = window.innerWidth - 2 * margin;
				left = margin;
			}
			popover.style.maxWidth = pw + 'px';
			var top = Math.max(margin, Math.min(r.top, window.innerHeight - 80));
			popover.style.left = left + 'px';
			popover.style.top = top + 'px';
		}

		function hidePopover() {
			if (popover) popover.hidden = true;
		}

		if (popover) document.body.appendChild(popover);

		resultsEl.addEventListener('mouseover', function (e) {
			var row = e.target && e.target.closest ? e.target.closest('a.hit') : null;
			if (!row) return;
			var idx = parseInt(row.dataset.idx, 10);
			showPopover(currentItems[idx], row);
		});
		resultsEl.addEventListener('mouseout', function (e) {
			var row = e.target && e.target.closest ? e.target.closest('a.hit') : null;
			if (row) hidePopover();
		});
		resultsEl.addEventListener('focusin', function (e) {
			var row = e.target && e.target.closest ? e.target.closest('a.hit') : null;
			if (!row) return;
			var idx = parseInt(row.dataset.idx, 10);
			showPopover(currentItems[idx], row);
		});
		resultsEl.addEventListener('focusout', hidePopover);
		window.addEventListener('scroll', hidePopover, true);
		window.addEventListener('resize', hidePopover);

		function runSearch() {
			var q = input.value.trim();
			var seq = ++searchSeq;
			if (q.length < 2) {
				statusEl.textContent = q.length === 1 ? '请至少输入 2 个字符' : '';
				resultsEl.innerHTML = '';
				currentItems = [];
				hidePopover();
				return;
			}
			statusEl.textContent = '搜索中…';
			var job;
			if (mode === 'title') {
				job = searchTitleMode(q);
			} else if (mode === 'body') {
				job = searchBodyMode(q);
			} else {
				job = Promise.all([searchTitleMode(q), searchBodyMode(q)]).then(function (parts) {
					var seen = {};
					var merged = [];
					parts[0].items.concat(parts[1].items).forEach(function (item) {
						if (seen[item.url]) return;
						seen[item.url] = true;
						merged.push(item);
					});
					var err = parts[0].error && parts[1].error ? parts[0].error : null;
					return { items: merged, error: err };
				});
			}
			job.then(function (res) {
				if (seq !== searchSeq) return;
				render(res.items, q, res.error);
			});
		}

		/* ---------- 事件 ---------- */

		modeBar.addEventListener('click', function (e) {
			var btn = e.target && e.target.closest ? e.target.closest('button[data-mode]') : null;
			if (!btn || MODES.indexOf(btn.dataset.mode) === -1) return;
			mode = btn.dataset.mode;
			modeBar.querySelectorAll('button').forEach(function (b) {
				b.classList.toggle('active', b === btn);
			});
			if (input.value.trim().length >= 2) runSearch();
			else input.focus();
		});

		document.addEventListener('click', function (e) {
			var el = e.target && e.target.closest ? e.target.closest('[data-search-open]') : null;
			if (el) {
				e.preventDefault();
				open();
			}
		});

		backdrop.addEventListener('click', close);
		document.addEventListener('keydown', function (e) {
			if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
				e.preventDefault();
				if (dialog.hidden) open();
				else close();
			}
			if (e.key === 'Escape' && !dialog.hidden) close();
		});

		input.addEventListener('input', function () {
			clearTimeout(debounceTimer);
			debounceTimer = setTimeout(runSearch, 180);
		});
	});
})();
