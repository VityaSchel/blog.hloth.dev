import { EditorState, type Transaction } from "prosemirror-state";
import { history, redo, undo } from "prosemirror-history";
import type { Node as PmNode } from "prosemirror-model";
import { createBaseline, serializeDoc } from "../src/mdx-doc/serialize";
import { serializeLineage } from "../src/mdx-doc/serialize/index";
import { remember } from "../src/mdx-doc/serialize/known";
import type { Baseline } from "../src/mdx-doc/serialize";
import { albumAt, type AlbumRef } from "../src/media/carousel";
import { loaded, run } from "./doc-fixture";

export const POST = [
	'import one from "./one.avif";',
	'import two from "./two.avif";',
	'import three from "./three.avif";',
	"",
	"Intro.",
	"",
	'<Carousel caption="Trip">',
	'\t<Image src={one} alt="one" />',
	"\t<Image",
	"\t\tsrc={two}",
	'\t\talt="two"',
	"\t\tblur",
	"\t>",
	"\t\tSecond *caption*",
	"\t</Image>",
	"\t<Image src={three} alt='three' />",
	"</Carousel>",
	"",
	"Middle.",
	"",
	"<Gallery>",
	'\t<Image src={one} alt="g1" />',
	'\t<Image src={two} alt="g2" />',
	"</Gallery>",
	"",
	"Outro.",
	"",
].join("\n");

export const albums = (doc: PmNode) => {
	const found: AlbumRef[] = [];
	doc.descendants((node, pos) => {
		const album = node.type.name === "carousel" || node.type.name === "gallery";
		if (album) found.push(albumAt(doc, pos)!);
		return !album;
	});
	return found;
};

export const topIndex = (doc: PmNode, text: string) => {
	let index = -1;
	doc.forEach((node, _, at) => {
		if (index < 0 && node.textContent === text) index = at;
	});
	return index;
};

export const saved = (doc: PmNode, baseline: Baseline) => {
	const frontmatter = baseline.frontmatter?.raw ?? null;
	const out = serializeLineage(
		{ doc, frontmatter, declarations: baseline.declarations },
		baseline,
	);
	const next = remember(createBaseline(out.source, out.lineage), baseline, {
		doc,
		frontmatter,
		...out,
	});
	return { source: out.source, next };
};

export const session = (source: string) => {
	const { baseline, doc } = loaded(source);
	remember(baseline, null, {
		doc,
		frontmatter: baseline.frontmatter?.raw ?? null,
		source,
	});
	const state = EditorState.create({ doc, plugins: [history()] });
	const apply = (tr: Transaction | null) => {
		if (!tr) throw new Error("no transaction");
		return state.apply(tr);
	};
	return { baseline, doc, state, apply };
};

export const roundTrip = (changed: EditorState, baseline: Baseline) => {
	const after = serializeDoc(changed.doc, baseline);
	const quick = serializeDoc(run(changed, undo).doc, baseline);
	const once = saved(changed.doc, baseline);
	const undone = run(changed, undo);
	const late = saved(undone.doc, once.next);
	const again = serializeDoc(run(undone, redo).doc, late.next);
	return { after, quick, late: late.source, again, once: once.source };
};
