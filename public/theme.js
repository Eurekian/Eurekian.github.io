// 主题与装饰开关初始化。放在 <head> 中同步加载以避免闪白（FOUC）。
// 约定：html[data-theme="dark"|"light"]（无存储时跟随系统）；html[data-deco="on"|"off"]（默认 on）。
(function () {
	'use strict';
	var root = document.documentElement;

	function load(key) {
		try {
			return localStorage.getItem(key);
		} catch (e) {
			return null;
		}
	}
	function save(key, value) {
		try {
			localStorage.setItem(key, value);
		} catch (e) {
			/* 隐私模式下 localStorage 不可用，忽略 */
		}
	}
	function systemDark() {
		return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
	}

	var storedTheme = load('theme');
	root.dataset.theme =
		storedTheme === 'dark' || storedTheme === 'light' ? storedTheme : systemDark() ? 'dark' : 'light';
	root.dataset.deco = load('deco') === 'off' ? 'off' : 'on';

	// 事件委托：任何带 data-theme-toggle / data-deco-toggle 的按钮都可切换
	document.addEventListener('click', function (event) {
		var t = event.target && event.target.closest ? event.target : null;
		if (!t) return;
		if (t.closest('[data-theme-toggle]')) {
			var next = root.dataset.theme === 'dark' ? 'light' : 'dark';
			root.dataset.theme = next;
			save('theme', next);
		} else if (t.closest('[data-deco-toggle]')) {
			var deco = root.dataset.deco === 'off' ? 'on' : 'off';
			root.dataset.deco = deco;
			save('deco', deco);
		}
	});
})();
