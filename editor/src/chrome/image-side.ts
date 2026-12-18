import type { Node as PmNode } from "prosemirror-model";
import {
	attributeValue,
	jsxAttributes,
	withAttribute,
	type JsxAttribute,
} from "../mdx-doc/attributes";

export type ImageSide = "left" | "right";

export const SIDE_TILT_RANGE = { min: -45, max: 45, step: 1 };

const SIDES: ImageSide[] = ["left", "right"];

export const isImageSide = (value: unknown): value is ImageSide =>
	SIDES.includes(value as ImageSide);

export const sideOf = (attributes: JsxAttribute[]): ImageSide | null => {
	const value = attributeValue(attributes, "side");
	return isImageSide(value) ? value : null;
};

export const defaultTilt = (side: ImageSide) => (side === "left" ? -4 : 4);

export const tiltOf = (attributes: JsxAttribute[]): number | null => {
	const text = attributeValue(attributes, "rotate")?.trim();
	if (!text) return null;
	const value = Number(text);
	return Number.isFinite(value) ? value : null;
};

export const withSide = (
	attributes: JsxAttribute[],
	side: ImageSide | null,
): JsxAttribute[] =>
	side === null
		? withAttribute(withAttribute(attributes, "side", null), "rotate", null)
		: withAttribute(attributes, "side", { kind: "string", value: side });

export const withTilt = (
	attributes: JsxAttribute[],
	tilt: number | null,
): JsxAttribute[] => {
	const side = sideOf(attributes);
	if (side === null) return attributes;
	return tilt === null || tilt === defaultTilt(side)
		? withAttribute(attributes, "rotate", null)
		: withAttribute(attributes, "rotate", {
				kind: "expression",
				value: String(tilt),
			});
};

export const tidyTilt = (text: string): number | null => {
	const parsed = Number.parseFloat(text);
	if (!text.trim() || Number.isNaN(parsed)) return null;
	const { min, max, step } = SIDE_TILT_RANGE;
	const clamped = Math.min(max, Math.max(min, parsed));
	return Number((Math.round(clamped / step) * step).toFixed(6)) || 0;
};

export const canSitBeside = (doc: PmNode, pos: number) =>
	doc.nodeAt(pos)?.type.name === "image" && doc.resolve(pos).depth === 0;

export const withoutSide = (item: PmNode): PmNode => {
	const attributes = jsxAttributes(item);
	if (sideOf(attributes) === null && tiltOf(attributes) === null) return item;
	return item.type.create(
		{ ...item.attrs, attributes: withSide(attributes, null) },
		item.content,
		item.marks,
	);
};
