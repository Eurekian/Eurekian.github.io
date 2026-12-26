// 全站交互增强（外部脚本，兼容严格 CSP）：
//   1. 手机端导航抽屉开关
//   2. 文章页顶部阅读进度线
//   3. 代码块一键复制
//   4. 「复制引用信息」按钮（data-copy-text）
//   5. 双击 KaTeX 公式复制 LaTeX 源码
//   6. 点击图表放大灯箱
//   7. 宽表格横向滚动渐隐阴影提示
//   8. 长文返回顶部按钮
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

		/* ---------- 5. 双击公式复制 LaTeX 源码 ---------- */
		var toastEl = null;
		var toastTimer = null;
		function showToast(message) {
			if (!toastEl) {
				toastEl = document.createElement('div');
				toastEl.className = 'copy-toast';
				toastEl.setAttribute('role', 'status');
				toastEl.setAttribute('aria-live', 'polite');
				document.body.appendChild(toastEl);
			}
			toastEl.textContent = message;
			toastEl.classList.add('visible');
			clearTimeout(toastTimer);
			toastTimer = setTimeout(function () {
				if (toastEl) toastEl.classList.remove('visible');
			}, 1700);
		}

		document.querySelectorAll('.prose .katex-display, .prose .katex').forEach(function (el) {
			if (el.classList.contains('katex') && el.closest('.katex-display')) return;
			var annotation = el.querySelector('annotation[encoding="application/x-tex"]');
			if (!annotation) return;
			var tex = (annotation.textContent || '').trim();
			if (!tex) return;
			el.classList.add('katex-copyable');
			el.setAttribute('title', '双击复制 LaTeX 源码');
			el.addEventListener('dblclick', function (e) {
				e.stopPropagation();
				var sel = window.getSelection ? window.getSelection() : null;
				if (sel && sel.removeAllRanges) sel.removeAllRanges();
				copyText(tex).then(
					function () {
						el.classList.add('copied');
						setTimeout(function () {
							el.classList.remove('copied');
						}, 900);
						showToast('已复制 LaTeX 源码');
					},
					function () {
						showToast('复制失败，请手动选中复制');
					}
				);
			});
		});

		/* ---------- 6. 点击图表放大灯箱 ---------- */
		var proseImgs = document.querySelectorAll('.prose img');
		if (proseImgs.length > 0 && typeof HTMLDialogElement !== 'undefined') {
			var lbDialog = null;
			var lbImg = null;
			var lbCap = null;
			function ensureLightbox() {
				if (lbDialog) return lbDialog;
				lbDialog = document.createElement('dialog');
				lbDialog.className = 'img-lightbox';
				lbDialog.setAttribute('aria-label', '放大查看图表');

				var frame = document.createElement('div');
				frame.className = 'img-lightbox-frame';

				var closeBtn = document.createElement('button');
				closeBtn.type = 'button';
				closeBtn.className = 'img-lightbox-close';
				closeBtn.setAttribute('aria-label', '关闭放大图');
				closeBtn.textContent = '×';
				closeBtn.addEventListener('click', function () {
					lbDialog.close();
				});

				lbImg = document.createElement('img');
				lbImg.className = 'img-lightbox-img';
				lbImg.addEventListener('click', function () {
					lbDialog.close();
				});

				lbCap = document.createElement('p');
				lbCap.className = 'img-lightbox-cap';

				frame.appendChild(closeBtn);
				frame.appendChild(lbImg);
				frame.appendChild(lbCap);
				lbDialog.appendChild(frame);

				lbDialog.addEventListener('click', function (e) {
					if (e.target === lbDialog) lbDialog.close();
				});
				document.body.appendChild(lbDialog);
				return lbDialog;
			}

			function findCaptionNode(img) {
				var next = img.nextElementSibling;
				if (next && (next.tagName === 'EM' || next.tagName === 'FIGCAPTION')) return next;
				var fig = img.closest ? img.closest('figure') : null;
				if (fig) {
					var fc = fig.querySelector('figcaption');
					if (fc) return fc;
				}
				return null;
			}

			function openLightbox(img) {
				var dlg = ensureLightbox();
				lbImg.src = img.currentSrc || img.src;
				lbImg.alt = img.alt || '';
				lbCap.textContent = '';
				var capNode = findCaptionNode(img);
				if (capNode) {
					Array.prototype.forEach.call(capNode.childNodes, function (n) {
						lbCap.appendChild(n.cloneNode(true));
					});
					lbCap.hidden = false;
				} else if (img.alt) {
					lbCap.textContent = img.alt;
					lbCap.hidden = false;
				} else {
					lbCap.hidden = true;
				}
				if (!dlg.open) dlg.showModal();
			}

			proseImgs.forEach(function (img) {
				img.classList.add('zoomable');
				img.setAttribute('tabindex', '0');
				img.setAttribute('role', 'button');
				img.setAttribute('aria-label', img.alt ? '放大查看：' + img.alt : '放大查看图表');
				img.setAttribute('title', '点击放大查看');
				img.addEventListener('click', function () {
					openLightbox(img);
				});
				img.addEventListener('keydown', function (e) {
					if (e.key === 'Enter' || e.key === ' ') {
						e.preventDefault();
						openLightbox(img);
					}
				});
			});
		}

		/* ---------- 7. 宽表格横向滚动渐隐阴影提示 ---------- */
		var proseTables = document.querySelectorAll('.prose table');
		if (proseTables.length > 0) {
			var tableWraps = [];
			proseTables.forEach(function (table) {
				if (table.closest && table.closest('.table-wrap')) return;
				var wrap = document.createElement('div');
				wrap.className = 'table-wrap';
				var scroller = document.createElement('div');
				scroller.className = 'table-scroll';
				table.parentNode.insertBefore(wrap, table);
				scroller.appendChild(table);
				wrap.appendChild(scroller);

				var sync = function () {
					var maxScroll = scroller.scrollWidth - scroller.clientWidth;
					wrap.classList.toggle('can-scroll-left', scroller.scrollLeft > 2);
					wrap.classList.toggle('can-scroll-right', maxScroll > 2 && scroller.scrollLeft < maxScroll - 2);
				};
				scroller.addEventListener('scroll', sync, { passive: true });
				tableWraps.push(sync);
				sync();
			});
			if (tableWraps.length > 0) {
				window.addEventListener(
					'resize',
					function () {
						tableWraps.forEach(function (fn) {
							fn();
						});
					},
					{ passive: true }
				);
				window.addEventListener('load', function () {
					tableWraps.forEach(function (fn) {
						fn();
					});
				});
			}
		}

		/* ---------- 8. 长文返回顶部按钮 ---------- */
		var topBtn = document.getElementById('back-to-top');
		if (topBtn) {
			var topTicking = false;
			var updateTopBtn = function () {
				var show = window.scrollY > 420;
				topBtn.classList.toggle('visible', show);
				topBtn.setAttribute('tabindex', show ? '0' : '-1');
				topBtn.setAttribute('aria-hidden', show ? 'false' : 'true');
				topTicking = false;
			};
			var scheduleTop = function () {
				if (!topTicking) {
					topTicking = true;
					requestAnimationFrame(updateTopBtn);
				}
			};
			window.addEventListener('scroll', scheduleTop, { passive: true });
			window.addEventListener('resize', scheduleTop, { passive: true });
			topBtn.addEventListener('click', function () {
				var reduced =
					window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
				window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
			});
			updateTopBtn();
		}
	});
})();
