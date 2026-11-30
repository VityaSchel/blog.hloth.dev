import { afterEach, describe, expect, test } from "bun:test";
import "./dom";
import type { JsxAttribute } from "../src/mdx-doc/attributes";
import { schema } from "../src/mdx-doc/schema";
import { fieldToFocus } from "../src/nodeviews/placeholder";

const alt: JsxAttribute = { kind: "string", name: "alt", value: "A cat" };
const blankImage = schema.nodes.image.create({
	name: "Image",
	attributes: [alt],
});

const panel = (markup: string) => {
	const root = document.createElement("div");
	root.innerHTML = markup;
	document.body.append(root);
	return root;
};

const DISPLAY_AS = `<div class="postkit-field" role="radiogroup" aria-labelledby="postkit-field-display-as-label"><button id="display-as">Image</button></div>`;

afterEach(() => document.body.replaceChildren());

describe("fieldToFocus picks the first missing field", () => {
	test.each([
		[
			"a field with the missing prop's id",
			`${DISPLAY_AS}<label class="postkit-field"><input id="postkit-field-src"></label>`,
			"postkit-field-src",
		],
		[
			"an asset field labelled by the missing prop, before other fields",
			`${DISPLAY_AS}<div role="group" data-asset-field aria-labelledby="postkit-field-src-label"><button id="asset-choose">Choose…</button></div>`,
			"asset-choose",
		],
		[
			"an asset field whose first button is disabled",
			`${DISPLAY_AS}<div role="group" data-asset-field aria-labelledby="postkit-field-src-label"><button disabled id="asset-off">Off</button><button id="asset-on">On</button></div>`,
			"asset-on",
		],
		[
			"the first field when the missing prop has no field",
			DISPLAY_AS,
			"display-as",
		],
	])("%s", (_, markup, id) => {
		expect(fieldToFocus(panel(markup), blankImage)?.id).toBe(id);
	});
});
