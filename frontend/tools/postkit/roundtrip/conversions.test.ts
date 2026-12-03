import { describe, expect, test } from "bun:test";
import { EditorState } from "prosemirror-state";
import type { Node as PmNode } from "prosemirror-model";
import { parseMdx } from "blog.hloth.dev-editor/src/mdx-doc/processor";
import {
	createBaseline,
	docFromBaseline,
	serializeDoc,
} from "blog.hloth.dev-editor/src/mdx-doc/serialize";
import {
	convertImageForm,
	imageFormEntries,
	imageHostAt,
	type ImageForm,
} from "blog.hloth.dev-editor/src/chrome/image-conversions";
import { posts } from "../corpus";
import { payloadOf } from "./payload";

const HOSTS = new Set(["image", "video", "panorama", "carousel"]);

const PER_FORM = 2;

const hostsOf = (doc: PmNode) => {
	const found: number[] = [];
	const counts = new Map<string, number>();
	doc.forEach((node, offset) => {
		const seen = counts.get(node.type.name) ?? 0;
		if (!HOSTS.has(node.type.name) || seen >= PER_FORM) return;
		counts.set(node.type.name, seen + 1);
		found.push(offset);
	});
	return found;
};

const lines = (text: string) => text.replace(/\n+/g, "\n");

const convert = (state: EditorState, pos: number, form: ImageForm) => {
	let next = state;
	const ok = convertImageForm(pos, form)(state, (tr) => {
		next = state.apply(tr);
	});
	return ok ? next : null;
};

const sorted = (values: string[]) => [...values].sort();

describe("image form conversions over the corpus", () => {
	for (const post of posts()) {
		const baseline = createBaseline(post.source);
		const state = EditorState.create({ doc: docFromBaseline(baseline) });
		const hosts = hostsOf(state.doc);
		if (!hosts.length) continue;
		test(`${post.slug}: every allowed conversion and its inverse round trips`, () => {
			let checked = 0;
			const original = payloadOf(parseMdx(post.source));
			for (const pos of hosts) {
				const host = imageHostAt(state.doc, pos)!;
				for (const entry of imageFormEntries(host)) {
					if (entry.key === host.form) continue;
					const converted = convert(state, pos, entry.key);
					expect(converted === null).toBe(entry.reason !== null);
					if (!converted) continue;
					const file = serializeDoc(converted.doc, baseline);
					const payload = payloadOf(parseMdx(file));
					expect(sorted(payload.attributes)).toEqual(
						sorted(original.attributes),
					);
					expect(payload.prose).toEqual(original.prose);
					const again = createBaseline(file);
					const back = convert(
						EditorState.create({ doc: docFromBaseline(again) }),
						pos,
						host.form,
					);
					expect(lines(back ? serializeDoc(back.doc, again) : "")).toBe(
						lines(post.source),
					);
					checked += 1;
				}
			}
			expect(checked).toBeGreaterThan(0);
		}, 60_000);
	}
});
