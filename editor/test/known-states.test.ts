import { describe, expect, test } from "bun:test";
import { createBaseline, docFromBaseline } from "../src/mdx-doc/serialize";
import { serializeLineage } from "../src/mdx-doc/serialize/index";
import { recall, remember } from "../src/mdx-doc/serialize/known";
import { stripSpans } from "../src/mdx-doc/spans";
import { typeAfter } from "./doc-fixture";

const ODD =
	"---\ntitle: x\n---\n\n<Image   src={a}\n alt='a'  />\n\nText *here*.\n";

const open = (source: string) => {
	const baseline = createBaseline(source);
	const doc = stripSpans(docFromBaseline(baseline));
	return { baseline, doc, frontmatter: baseline.frontmatter?.raw ?? null };
};

const write = (
	doc: ReturnType<typeof open>["doc"],
	baseline: ReturnType<typeof open>["baseline"],
	frontmatter: string | null,
) =>
	serializeLineage(
		{ doc, frontmatter, declarations: baseline.declarations },
		baseline,
	);

describe("a document state that was saved before writes the same bytes again", () => {
	test("returning to the opened document writes the file exactly", () => {
		const { baseline, doc, frontmatter } = open(ODD);
		remember(baseline, null, { doc, frontmatter, source: ODD });
		const edited = typeAfter(doc, "Text", "!");
		const out = write(edited, baseline, frontmatter);
		const next = remember(createBaseline(out.source, out.lineage), baseline, {
			doc: edited,
			frontmatter,
			...out,
		});
		expect(out.source).not.toBe(ODD);
		expect(write(doc, next, frontmatter).source).toBe(ODD);
		expect(write(edited, next, frontmatter).source).toBe(out.source);
	});

	test("a different frontmatter or document is not recalled", () => {
		const { baseline, doc, frontmatter } = open(ODD);
		remember(baseline, null, { doc, frontmatter, source: ODD });
		expect(recall(baseline, doc, frontmatter)?.source).toBe(ODD);
		expect(recall(baseline, doc, "title: y")).toBeNull();
		expect(
			recall(baseline, typeAfter(doc, "Text", "?"), frontmatter),
		).toBeNull();
	});

	test("it keeps the newest 32 states and no duplicates", () => {
		const { baseline, doc, frontmatter } = open(ODD);
		let current = remember(baseline, null, { doc, frontmatter, source: ODD });
		for (let index = 0; index < 40; index += 1) {
			const next = typeAfter(doc, "Text", String(index));
			current = remember(createBaseline(ODD), current, {
				doc: next,
				frontmatter,
				source: `${index}`,
			});
		}
		current = remember(createBaseline(ODD), current, {
			doc,
			frontmatter,
			source: "again",
		});
		expect(current.known).toHaveLength(32);
		expect(current.known!.filter((state) => state.doc.eq(doc))).toHaveLength(1);
		expect(recall(current, doc, frontmatter)?.source).toBe("again");
	});
});
