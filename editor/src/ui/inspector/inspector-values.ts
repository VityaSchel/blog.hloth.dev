import type { PropSpec } from "blog.hloth.dev-shared/src/component-specs";
import type { JsxAttribute } from "../../mdx-doc/attributes";

export type NamedAttribute = Exclude<JsxAttribute, { kind: "spread" }>;

export type HeadroomReads = {
	stops: (identifier: string) => number | null | undefined;
	rendered: () => number | null;
};

export const namedAttribute = (
	attributes: JsxAttribute[],
	name: string,
): NamedAttribute | undefined =>
	attributes.find(
		(attribute): attribute is NamedAttribute =>
			attribute.kind !== "spread" && attribute.name === name,
	);

export const fallbackFor = (
	attributes: JsxAttribute[],
	props: PropSpec[],
	prop: PropSpec | undefined,
): boolean => {
	if (prop?.kind !== "boolean") return false;
	return typeof prop.fallback === "object"
		? !isOn(attributes, props, prop.fallback.not)
		: (prop.fallback ?? false);
};

export const isOn = (
	attributes: JsxAttribute[],
	props: PropSpec[],
	name: string,
): boolean => {
	const attribute = namedAttribute(attributes, name);
	if (attribute?.kind === "boolean") return true;
	if (attribute?.kind === "expression")
		return attribute.value.trim() === "true";
	return fallbackFor(
		attributes,
		props,
		props.find((prop) => prop.name === name),
	);
};

const isImageAsset = (prop: PropSpec) =>
	prop.kind === "asset" && prop.accept === "image";

export const headroomFor = (
	attributes: JsxAttribute[],
	props: PropSpec[],
	prop: PropSpec,
	reads: HeadroomReads,
): number | null => {
	if (!isImageAsset(prop)) return null;
	const attribute = namedAttribute(attributes, prop.name);
	const known =
		attribute?.kind === "expression" ? reads.stops(attribute.value) : undefined;
	if (known === null) return null;
	const single = props.filter(isImageAsset).length === 1;
	const rendered = single ? reads.rendered() : null;
	return rendered ?? known ?? null;
};
