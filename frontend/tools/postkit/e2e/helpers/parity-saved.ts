import {
	componentSpec,
	type PropSpec,
} from "blog.hloth.dev-shared/src/component-specs";
import {
	createBaseline,
	docFromBaseline,
} from "blog.hloth.dev-editor/src/mdx-doc/index.ts";
import type { JsxAttribute } from "blog.hloth.dev-editor/src/mdx-doc/attributes.ts";
import { SENTINEL, type ParityCase } from "./parity-matrix";

const ASSET = "<asset>";

const savedAttributes = (source: string, component: string) => {
	const doc = docFromBaseline(createBaseline(source));
	const found: JsxAttribute[][] = [];
	let after = false;
	doc.descendants((node) => {
		if (node.isTextblock && node.textContent.trim() === SENTINEL) after = true;
		else if (after && node.attrs.name === component)
			found.push(node.attrs.attributes as JsxAttribute[]);
		return true;
	});
	return found;
};

const rounded = (prop: Extract<PropSpec, { kind: "number" }>, raw: string) => {
	const clamped = Math.min(prop.max, Math.max(prop.min, Number(raw)));
	const decimals = String(prop.step).split(".")[1]?.length ?? 0;
	return String(
		Number((Math.round(clamped / prop.step) * prop.step).toFixed(decimals)),
	);
};

const expectations = (entry: ParityCase, props: PropSpec[]) => {
	const wanted = new Map<string, string | null>();
	for (const step of entry.steps) {
		const prop = props.find((candidate) => candidate.label === step.label)!;
		if (step.kind === "switch") {
			wanted.set(prop.name, String(step.on));
			const requires = "requires" in prop ? prop.requires : undefined;
			if (step.on && requires) wanted.set(requires, "true");
			for (const other of props)
				if (!step.on && "requires" in other && other.requires === prop.name)
					wanted.set(other.name, "false");
		} else if (step.kind === "asset") wanted.set(prop.name, ASSET);
		else {
			const value = step.kind === "emoji" ? step.code : step.value;
			const fixed = prop.kind === "string" && prop.required && !prop.allowEmpty;
			if (!value && fixed) continue;
			wanted.set(
				prop.name,
				!value ? null : prop.kind === "number" ? rounded(prop, value) : value,
			);
			const excluded = "excludes" in prop ? prop.excludes : undefined;
			if (value && excluded) wanted.set(excluded, null);
		}
	}
	return wanted;
};

const valueOf = (attributes: JsxAttribute[], name: string) => {
	const found = attributes.find(
		(attribute) => attribute.kind !== "spread" && attribute.name === name,
	);
	if (!found || found.kind === "spread") return null;
	return found.kind === "boolean" ? "true" : found.value.trim() || null;
};

const effective = (prop: PropSpec, attributes: JsxAttribute[]) => {
	const value = valueOf(attributes, prop.name);
	if (prop.kind !== "boolean" || value !== null) return value;
	const fallback = prop.fallback;
	if (typeof fallback === "object")
		return String(valueOf(attributes, fallback.not) !== "true");
	return String(fallback ?? false);
};

const matches = (prop: PropSpec, got: string | null, want: string | null) => {
	if (want === ASSET) return got !== null;
	if (prop.kind === "number" && got !== null && want !== null)
		return Number(got) === Number(want);
	return got === want;
};

export const savedMismatches = (
	source: string,
	component: string,
	cases: ParityCase[],
) => {
	const spec = componentSpec(component)!;
	if (spec.inline) return [];
	const saved = savedAttributes(source, component);
	return cases.flatMap((entry, index) =>
		[...expectations(entry, spec.props)].flatMap(([name, want]) => {
			const prop = spec.props.find((candidate) => candidate.name === name)!;
			const got = effective(prop, saved[index] ?? []);
			return matches(prop, got, want)
				? []
				: [
						`case ${index + 1} ${entry.prop}=${entry.value}: saved ${name}=${got} ≠ ${want}`,
					];
		}),
	);
};

export const savedEmojiMismatches = (source: string, cases: ParityCase[]) => {
	const tags =
		source.slice(source.indexOf(SENTINEL)).match(/<Emoji[^>]*>/g) ?? [];
	return cases.flatMap((entry, index) => {
		const step = entry.steps.find((candidate) => candidate.kind === "emoji");
		if (!step || step.kind !== "emoji") return [];
		return tags[index]?.includes(`icon="${step.code}"`)
			? []
			: [`case ${index + 1}: saved ${tags[index]} lacks icon="${step.code}"`];
	});
};
