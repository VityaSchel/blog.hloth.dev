import { CONTENT_CHANGED_EVENT } from "./reload-classifier";

const RELOAD_DEBOUNCE_MS = 750;

export const contentReloadPageScript = `
if (import.meta.hot) {
	let timer;
	import.meta.hot.on("vite:ws:disconnect", () =>
		location.pathname.startsWith("/editor") ? new Promise(() => {}) : undefined,
	);
	import.meta.hot.on(${JSON.stringify(CONTENT_CHANGED_EVENT)}, () => {
		if (location.pathname.startsWith("/editor")) return;
		clearTimeout(timer);
		timer = setTimeout(() => location.reload(), ${RELOAD_DEBOUNCE_MS});
	});
}
`;
