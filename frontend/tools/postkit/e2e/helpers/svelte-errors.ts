import type { Page } from "@playwright/test";

const SVELTE_ERROR = /svelte\.dev\/e\//;

export const watchSvelteErrors = (page: Page) => {
	const seen: string[] = [];
	page.on("pageerror", (error) => {
		const text = `${error.name}: ${error.message}`;
		if (SVELTE_ERROR.test(text)) seen.push(text.split("\n")[0]);
	});
	return seen;
};
