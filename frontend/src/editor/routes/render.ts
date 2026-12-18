import type { APIRoute } from "astro";
import { AsyncLocalStorage } from "node:async_hooks";
import { experimental_AstroContainer } from "astro/container";
import mdxRenderer from "@astrojs/mdx/server.js";
import svelteRenderer from "@astrojs/svelte/server.js";
import { components } from "$ui/content";
import PostBanner from "../server/PostBanner.astro";
import { loadAsset, renderProps } from "../server/props";
import { renderBatch } from "../server/render-batch";
import { sanitizeFragment } from "../server/sanitize";
import { freshPreviews } from "../server/fresh-previews";
import type {
	RenderItem,
	RenderOutcome,
	RenderPayload,
	RenderResult,
} from "blog.hloth.dev-editor/src/api";

export const prerender = false;

const RENDER_TIMEOUT_MS = 15_000;

const container = await experimental_AstroContainer.create();
container.addServerRenderer({ name: "astro:jsx", renderer: mdxRenderer });
container.addServerRenderer({
	name: "@astrojs/svelte",
	renderer: svelteRenderer,
});

const registry = { ...components, PostBanner };

const hydrated = new AsyncLocalStorage<boolean>();
const drafts = new AsyncLocalStorage<Set<string>>();
const fresh = new AsyncLocalStorage<Map<string, unknown>>();
Object.assign(globalThis, {
	hydratedIslandRender: () => hydrated.getStore() === true,
	postkitDraftPreview: (url: string) => {
		const missing = drafts.getStore();
		missing?.add(url);
		return missing !== undefined;
	},
	postkitFreshPreview: (file: string) => fresh.getStore()?.get(file),
});

const renderOne = async (
	slug: string,
	item: RenderItem,
	request: Request,
): Promise<RenderOutcome> => {
	const component = registry[item.name as keyof typeof registry];
	if (!component) return { status: "unknown-component", name: item.name };
	const props = await renderProps(slug, item.attributes);
	const unresolved = Object.keys(props).filter(
		(name) => props[name] === undefined,
	);
	if (unresolved.length)
		return { status: "error", message: `unresolved: ${unresolved.join(", ")}` };
	if (item.name === "PostBanner") props.slug = slug;
	if (item.name === "img" && typeof props.src === "string")
		props.src = (await loadAsset(slug, props.src)) ?? props.src;
	const missing = new Set<string>();
	const files = await freshPreviews(item);
	const html = await fresh.run(files, () =>
		drafts.run(missing, () =>
			hydrated.run(true, () =>
				container.renderToString(component, {
					props,
					request,
					slots: item.children ? { default: item.children } : undefined,
				}),
			),
		),
	);
	return {
		status: "ok",
		html: sanitizeFragment(html),
		...(missing.size ? { preview: "missing" as const } : {}),
	};
};

export const POST: APIRoute = async ({ request }) => {
	const { slug, items } = (await request.json()) as RenderPayload;
	if (!slug || !Array.isArray(items))
		return Response.json({ status: "invalid" }, { status: 400 });
	const results = await renderBatch(
		items,
		(item) => renderOne(slug, item, request),
		RENDER_TIMEOUT_MS,
	);
	return Response.json({ results } satisfies RenderResult);
};
