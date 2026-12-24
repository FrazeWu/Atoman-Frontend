export function clearBootShell(immediate = false) {
	const remove = () => {
		const win = window as Window & { __atomanBootShellTimer?: number };
		const timer = win.__atomanBootShellTimer;
		if (typeof timer === "number") {
			window.clearTimeout(timer);
			delete win.__atomanBootShellTimer;
		}
		delete document.documentElement.dataset.bootShell;
	};
	if (immediate || typeof document === "undefined") {
		remove();
		return;
	}
	const pendingStyles = Array.from(
		document.querySelectorAll<HTMLLinkElement>('link[rel="preload"][as="style"]'),
	);
	if (!pendingStyles.length) {
		remove();
		return;
	}
	let remaining = pendingStyles.length;
	const done = () => {
		remaining -= 1;
		if (remaining <= 0) remove();
	};
	for (const link of pendingStyles) {
		link.addEventListener("load", done, { once: true });
		link.addEventListener("error", done, { once: true });
	}
	window.setTimeout(remove, 800);
}
