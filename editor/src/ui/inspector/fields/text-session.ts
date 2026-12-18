import type { AttributeInput, JsxAttribute } from "../../../mdx-doc/attributes";
import { textInput, textOf } from "../../../mdx-doc/text-attribute";

export const CODE_NOTE = "Written as code in the file. Edit it there.";

export type TextRead = { value: string; code: boolean };

export const readText = (attribute: JsxAttribute | undefined): TextRead => {
	const text = textOf(attribute);
	return text === null
		? {
				value: attribute && "value" in attribute ? attribute.value : "",
				code: true,
			}
		: { value: text, code: false };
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
