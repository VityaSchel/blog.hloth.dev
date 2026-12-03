import type { AttributeInput, JsxAttribute } from "./attributes";
import { quoteString, stringLiteral } from "./string-literal";

const LINE_BREAK = /[\n\r\u2028\u2029]/;

export const hasLineBreak = (text: string) => LINE_BREAK.test(text);

export const textOf = (attribute: JsxAttribute | undefined): string | null => {
	if (attribute?.kind === "string") return attribute.value;
	if (attribute?.kind !== "expression") return "";
	return stringLiteral(attribute.value)?.text ?? null;
};

export type TextWrite = {
	current: JsxAttribute | undefined;
	origin: JsxAttribute | undefined;
	required: boolean;
};

export const textInput = (
	text: string,
	{ current, origin, required }: TextWrite,
): AttributeInput => {
	if (!text && !required) return null;
	const form =
		origin?.kind === "expression" && current?.kind === "expression"
			? stringLiteral(current.value)
			: null;
	if (form)
		return {
			kind: "expression",
			value: `${form.lead}${quoteString(text, form.quote)}${form.trail}`,
		};
	if (hasLineBreak(text))
		return { kind: "expression", value: quoteString(text, '"') };
	return { kind: "string", value: text };
};

export const multilineText = (
	attribute: JsxAttribute | undefined,
	caption: boolean,
) => caption || hasLineBreak(textOf(attribute) ?? "");
