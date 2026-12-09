import type { PropSpec } from "blog.hloth.dev-shared/src/component-specs";
import {
	hasAttribute,
	withAttribute,
	type AttributeInput,
	type JsxAttribute,
} from "../mdx-doc/attributes";

export type Companion = [string, AttributeInput];

const expression = (value: string): AttributeInput => ({
	kind: "expression",
	value,
});

export const companionsOf = (
	prop: PropSpec | undefined,
	identifiers: readonly string[],
): Companion[] => {
	if (prop?.kind !== "asset") return [];
	const [, hvc1, poster] = identifiers;
	const companions: Companion[] = [];
	if (prop.companion && hvc1)
		companions.push([prop.companion, expression(hvc1)]);
	if (prop.poster)
		companions.push([prop.poster, poster ? expression(poster) : null]);
	return companions;
};

export const placeCompanion = (
	attributes: JsxAttribute[],
	[name, input]: Companion,
	order: readonly string[],
): JsxAttribute[] => {
	if (input === null || hasAttribute(attributes, name))
		return withAttribute(attributes, name, input);
	const earlier = new Set(order.slice(0, Math.max(order.indexOf(name), 0)));
	const at = attributes.findLastIndex(
		(attribute) => "name" in attribute && earlier.has(attribute.name),
	);
	return [
		...attributes.slice(0, at + 1),
		...withAttribute([], name, input),
		...attributes.slice(at + 1),
	];
};

export const withCompanions = (
	attributes: JsxAttribute[],
	prop: PropSpec | undefined,
	identifiers: readonly string[],
	order: readonly string[],
) =>
	companionsOf(prop, identifiers).reduce(
		(next, companion) => placeCompanion(next, companion, order),
		attributes,
	);
