import type { AttributeInput, JsxAttribute } from "../../../mdx-doc/attributes";
import {
	multilineText,
	textInput,
	textOf,
} from "../../../mdx-doc/text-attribute";

export const CODE_NOTE = "Written as code in the file. Edit it there.";

export type TextRead = { value: string; code: boolean; multiline: boolean };

export const readText = (
	attribute: JsxAttribute | undefined,
	caption: boolean,
): TextRead => {
	const text = textOf(attribute);
	if (text === null)
		return {
			value: attribute && "value" in attribute ? attribute.value : "",
			code: true,
			multiline: false,
		};
	return {
		value: text,
		code: false,
		multiline: multilineText(attribute, caption),
	};
};

export const textSession = (
	current: () => JsxAttribute | undefined,
	required: () => boolean,
) => {
	let start: { origin: JsxAttribute | undefined } | null = null;
	return {
		read: readText,
		open: () => {
			start = { origin: current() };
		},
		close: () => {
			start = null;
		},
		input: (text: string): AttributeInput => {
			const now = current();
			return textInput(text, {
				current: now,
				origin: start ? start.origin : now,
				required: required(),
			});
		},
	};
};
