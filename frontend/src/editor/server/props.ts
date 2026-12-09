import { literalValue } from "blog.hloth.dev-editor/src/host/literal";
import type { JsxAttribute } from "blog.hloth.dev-editor/src/mdx-doc/attributes";
import { assetDirectory } from "blog.hloth.dev-editor/src/host/documents";
import {
	assetModuleId,
	resolveAsset,
} from "blog.hloth.dev-editor/src/host/asset-trash";
import { importBindings } from "blog.hloth.dev-editor/src/host/bindings";

const assets = import.meta.glob<{ default: unknown }>(
	"/src/content/**/*.{avif,webp,png,jpg,jpeg,gif,svg,mp4,webm,mov}",
);

export const loadAsset = async (
	slug: string,
	specifier: string,
): Promise<unknown | undefined> => {
	const [file, query] = specifier.split("?");
	const absolute = resolveAsset(assetDirectory(slug), file);
	if (!absolute) return undefined;
	const key = assetModuleId(absolute);
	const loaded = (await (query
		? import(/* @vite-ignore */ `${key}?${query}`)
		: (assets[key]?.() ?? import(/* @vite-ignore */ key)))) as {
		default: unknown;
	};
	return loaded.default;
};

export const renderProps = async (
	slug: string,
	attributes: JsxAttribute[],
): Promise<Record<string, unknown>> => {
	const bindings = await importBindings(slug);
	const props: Record<string, unknown> = {};
	for (const attribute of attributes) {
		if (attribute.kind === "spread") continue;
		if (attribute.kind === "boolean") props[attribute.name] = true;
		else if (attribute.kind === "string")
			props[attribute.name] = attribute.value;
		else {
			const specifier = bindings.get(attribute.value);
			props[attribute.name] = specifier
				? await loadAsset(slug, specifier)
				: literalValue(attribute.value);
		}
	}
	return props;
};
