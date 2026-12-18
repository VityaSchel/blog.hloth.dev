import { expect, test } from "bun:test";
import { history, undo } from "prosemirror-history";
import { EditorState } from "prosemirror-state";
import {
	convertImageForm,
	type ImageForm,
} from "../src/chrome/image-conversions";
import { createBaseline, serializeDoc } from "../src/mdx-doc/serialize";
import { serializeLineage } from "../src/mdx-doc/serialize/index";
import type { Node as PmNode } from "prosemirror-model";
import type { Baseline } from "../src/mdx-doc/serialize";
import { byName, find, loaded, run } from "./doc-fixture";

const SOURCE =
	'import a from "./a.avif";\n\nOne.\n\n<Image\n\tsrc={a}\n\talt=\'q "x" y\'\n/>\n\nTwo.\n';

const save = (doc: PmNode, baseline: Baseline) => {
	const saved = serializeLineage(
		{ doc, frontmatter: null, declarations: baseline.declarations },
		baseline,
	);
	return createBaseline(saved.source, saved.lineage);
};

test.each(["panorama", "carousel", "gallery"] as ImageForm[])(
	"undoing a conversion to %s after a save restores the image's bytes",
	(form) => {
		const { baseline, doc } = loaded(SOURCE);
		const state = EditorState.create({ doc, plugins: [history()] });
		const pos = find(doc, byName("image"));
		const converted = run(state, convertImageForm(pos, form));
		const after = save(converted.doc, baseline);
		expect(serializeDoc(run(converted, undo).doc, after)).toBe(SOURCE);
		const back = run(converted, convertImageForm(pos, "image"));
		expect(serializeDoc(back.doc, after)).toBe(SOURCE);
	},
);
