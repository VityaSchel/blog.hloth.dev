import { afterEach, beforeAll } from "bun:test";
import "./dom";
import { clientModule, useSvelteClient } from "./svelte-client";

type Svelte = typeof import("svelte");

useSvelteClient();

let svelte: Svelte;
let mounted: Record<string, unknown> | undefined;

export const useMount = () => {
	beforeAll(async () => {
		svelte = (await clientModule("svelte", import.meta.path)) as Svelte;
	});
	afterEach(() => {
		if (mounted) svelte.unmount(mounted);
		mounted = undefined;
		document.body.innerHTML = "";
	});
};

export const flush = async () => {
	for (let round = 0; round < 3; round++) {
		svelte.flushSync();
		await Bun.sleep(0);
	}
};

export const mountFixture = async (
	fixture: string,
	props: Record<string, unknown> = {},
) => {
	const component = (await import(`./${fixture}-fixture.svelte`)).default;
	mounted = svelte.mount(component, { target: document.body, props });
	await flush();
	return props;
};

export const one = (selector: string) => {
	const found = document.querySelector<HTMLElement>(selector);
	if (!found) throw new Error(`missing ${selector}`);
	return found;
};

export const all = (selector: string) => [
	...document.querySelectorAll<HTMLElement>(selector),
];

export const text = (element: Element | null) =>
	element?.textContent?.replace(/\s+/g, " ").trim() ?? "";
