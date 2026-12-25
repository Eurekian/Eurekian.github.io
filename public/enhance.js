// 全站交互增强（外部脚本，兼容严格 CSP）：
//   1. 手机端导航抽屉开关
//   2. 文章页顶部阅读进度线
//   3. 代码块一键复制
//   4. 「复制引用信息」按钮（data-copy-text）
(function () {
	'use strict';

	function ready(fn) {
		if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn);
		else fn();
	}

	function copyText(text) {
		if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
		return new Promise(function (resolve, reject) {
			var ta = document.createElement('textarea');
			ta.value = text;
			ta.style.position = 'fixed';
			ta.style.opacity = '0';
			document.body.appendChild(ta);
			ta.select();
			try {
				document.execCommand('copy') ? resolve() : reject();
			} catch (e) {
				reject(e);
			}
			document.body.removeChild(ta);
		});
	}

	function flash(btn, okText) {
		var old = btn.dataset.label || btn.textContent;
		btn.dataset.label = old;
		btn.textContent = okText;
		btn.classList.add('done');
		setTimeout(function () {
			btn.textContent = old;
			btn.classList.remove('done');
		}, 1600);
	}

	ready(function () {
		var root = document.documentElement;

		/* ---------- 1. 导航抽屉 ---------- */
		var menuBtn = document.querySelector('[data-menu-toggle]');
		var navLinks = document.getElementById('primary-links');
		function setMenu(open) {
			root.classList.toggle('menu-open', open);
			if (menuBtn) {
				menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
				menuBtn.setAttribute('aria-label', open ? '关闭导航菜单' : '打开导航菜单');
			}
		}
		if (menuBtn) {
			menuBtn.addEventListener('click', function (e) {
				e.stopPropagation();
				setMenu(!root.classList.contains('menu-open'));
			});
			if (navLinks) {
				navLinks.addEventListener('click', function (e) {
					if (e.target && e.target.closest && e.target.closest('a')) setMenu(false);
				});
			}
			document.addEventListener('click', function (e) {
				if (!root.classList.contains('menu-open')) return;
				if (e.target && e.target.closest && e.target.closest('#primary-links')) return;
				setMenu(false);
			});
			document.addEventListener('keydown', function (e) {
				if (e.key === 'Escape') setMenu(false);
			});
			window.addEventListener('resize', function () {
				if (window.innerWidth > 860) setMenu(false);
			});
		}

		/* ---------- 2. 阅读进度线 ---------- */
		var bar = document.querySelector('.read-progress');
		if (bar) {
			var ticking = false;
			var update = function () {
				var maxScroll = document.documentElement.scrollHeight - window.innerHeight;
				var done = maxScroll > 0 ? Math.min(1, Math.max(0, window.scrollY / maxScroll)) : 0;
				bar.style.transform = 'scaleX(' + done.toFixed(4) + ')';
				ticking = false;
			};
			var schedule = function () {
				if (!ticking) {
					ticking = true;
					requestAnimationFrame(update);
				}
			};
			window.addEventListener('scroll', schedule, { passive: true });
			window.addEventListener('resize', schedule, { passive: true });
			window.addEventListener('hashchange', schedule);
			update();
		}

		/* ---------- 3. 代码块复制 ---------- */
		document.querySelectorAll('.prose pre').forEach(function (pre) {
			var btn = document.createElement('button');
			btn.type = 'button';
			btn.className = 'copy-btn';
			btn.textContent = '复制';
			btn.setAttribute('aria-label', '复制代码');
			btn.addEventListener('click', function () {
				var code = pre.querySelector('code');
				copyText((code || pre).innerText.replace(/\n$/, '')).then(
					function () {
						flash(btn, '已复制');
					},
					function () {
						flash(btn, '复制失败');
					}
				);
			});
			pre.appendChild(btn);
		});

		/* ---------- 4. 复制引用 ---------- */
		document.querySelectorAll('[data-copy-text]').forEach(function (btn) {
			btn.addEventListener('click', function () {
				copyText(btn.getAttribute('data-copy-text')).then(
					function () {
						flash(btn, '已复制引用');
					},
					function () {
						flash(btn, '复制失败');
					}
				);
			});
		});
	});
})();
