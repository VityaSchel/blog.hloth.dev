import { EditorState } from "prosemirror-state";
import type { Node as PmNode } from "prosemirror-model";
import { blockMenuModel } from "../src/chrome/block-actions";
import { docOf } from "./doc-fixture";

const SOURCE = `## First heading

A paragraph of text.

Another paragraph.

- One
- Two

> A quote line.

\`\`\`js
const code = 1;
\`\`\`

<Callout icon="smarty">Inside the callout.</Callout>

import pic from "./a.avif";

<Image src={pic} alt="An image" />

<Carousel>
	<Image src={pic} alt="one" />
	<Image src={pic} alt="two" />
	<Image src={pic} alt="three" />
</Carousel>

<Embed url="https://www.youtube.com/watch?v=abc" />

| a | b |
| - | - |
| 1 | 2 |

A note follows.[^1]

The last paragraph.

[^1]: The note.
`;

export const doc = docOf(SOURCE);
export const state = EditorState.create({ doc });

export const posOf = (match: (node: PmNode) => boolean) => {
	let found = -1;
	doc.descendants((node, pos) => {
		if (found >= 0) return false;
		if (match(node)) found = pos;
		return found < 0;
	});
	if (found < 0) throw new Error("no such block");
	return found;
};

export const named = (name: string) => (node: PmNode) =>
	node.type.name === name || node.attrs.name === name;
export const texted = (type: string, text: string) => (node: PmNode) =>
	node.type.name === type && node.textContent.startsWith(text);

export const rows = (target: Parameters<typeof blockMenuModel>[1]) =>
	blockMenuModel(state, target).groups.map((group) =>
		group.map(({ id, enabled }) => (enabled ? id : `${id}:disabled`)),
	);

export const block = (match: (node: PmNode) => boolean) =>
	rows({ kind: "block", pos: posOf(match) });
