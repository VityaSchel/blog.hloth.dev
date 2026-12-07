import type { Node } from "prosemirror-model";
import { resolveEmbed } from "blog.hloth.dev-shared/src/embed-services";
import type { JsxAttribute } from "../mdx-doc/attributes";

export type PreviewName = "Embed" | "RichLink";
export type PreviewTarget = { name: PreviewName; url: string };

const PRIVATE_HOST =
	/^(localhost|.+\.(localhost|local|internal|lan|home\.arpa)|(0|10|127)\.[\d.]+|169\.254\.[\d.]+|192\.168\.[\d.]+|172\.(1[6-9]|2\d|3[01])\.[\d.]+|\[.*\])$/i;

export const publicHttpUrl = (url: string) => {
	try {
		const { protocol, hostname } = new URL(url);
		return (
			(protocol === "https:" || protocol === "http:") &&
			hostname.includes(".") &&
			!PRIVATE_HOST.test(hostname)
		);
	} catch {
		return false;
	}
};

const embedsWithPreview = (url: string) => {
	try {
		return Boolean(resolveEmbed(url, undefined, null).preview);
	} catch {
		return false;
	}
};

export const previewTarget = (
	name: unknown,
	url: unknown,
): PreviewTarget | null => {
	if (name !== "Embed" && name !== "RichLink") return null;
	if (typeof url !== "string" || !publicHttpUrl(url)) return null;
	if (name === "Embed" && !embedsWithPreview(url)) return null;
	return { name, url };
};

export const attributesTarget = (name: unknown, attributes: JsxAttribute[]) => {
	if (attributes.some((entry) => "name" in entry && entry.name === "service"))
		return null;
	const url = attributes.find(
		(entry) => entry.kind === "string" && entry.name === "url",
	);
	return previewTarget(name, url?.kind === "string" ? url.value : undefined);
};

export const nodeTarget = (node: Node) =>
	attributesTarget(
		node.attrs.name,
		(node.attrs.attributes as JsxAttribute[] | undefined) ?? [],
	);

export const targetKey = (target: PreviewTarget) =>
	`${target.name} ${target.url}`;

const RAW_TAG = /<(Embed|RichLink)\b([^>]*)>/g;

export const sourceTargets = (source: string) =>
	[...source.matchAll(RAW_TAG)].flatMap(([, name, attributes = ""]) => {
		if (/\bservice=/.test(attributes)) return [];
		const target = previewTarget(name, /\burl="([^"]+)"/.exec(attributes)?.[1]);
		return target ? [target] : [];
	});

const scanned = new WeakMap<Node, PreviewTarget[]>();

const scan = (node: Node) => {
	const found: PreviewTarget[] = [];
	const visit = (child: Node) => {
		const target = nodeTarget(child);
		if (target) found.push(target);
		if (child.type.name === "unknownBlock")
			found.push(...sourceTargets(String(child.attrs.value ?? "")));
		if (!child.isTextblock) child.forEach(visit);
	};
	visit(node);
	return found;
};

export const docTargets = (doc: Node) => {
	const targets = new Map<string, PreviewTarget>();
	doc.forEach((block) => {
		let found = scanned.get(block);
		if (!found) scanned.set(block, (found = scan(block)));
		for (const target of found) targets.set(targetKey(target), target);
	});
	return targets;
};

export const addedTargets = (before: Node, after: Node) => {
	const known = docTargets(before);
	return [...docTargets(after)]
		.filter(([key]) => !known.has(key))
		.map(([, target]) => target);
};
