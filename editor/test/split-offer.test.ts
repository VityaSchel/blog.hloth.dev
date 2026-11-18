import { describe, expect, test } from "bun:test";
import { plugin } from "bun";
import { readFileSync } from "node:fs";
import { compileModule } from "svelte/compiler";
import { EditorState } from "prosemirror-state";
import { figureDoc, paragraph } from "./doc-fixture";

const typescript = new Bun.Transpiler({ loader: "ts" });

plugin({
	name: "split-offer-runes",
	setup(build) {
		build.onLoad(
			{ filter: /[\\/]ui[\\/]inspector[\\/]split-offer\.svelte\.ts$/ },
			({ path: filename }) => ({
				contents: compileModule(
					typescript.transformSync(readFileSync(filename, "utf8")),
					{ filename, generate: "client" },
				).js.code,
				loader: "js",
			}),
		);
	},
});

const { SPLIT_OFFER_MS, dropSplitOffer, offerSplit, splitOfferAt } =
	await import("../src/ui/inspector/split-offer.svelte");

const stateOf = () => EditorState.create({ doc: figureDoc() });

describe("the 8-s Split offer (q8)", () => {
	test("lasts 8 s by default", () => expect(SPLIT_OFFER_MS).toBe(8000));

	test("shows only for the carousel it was offered for", () => {
		const state = stateOf();
		offerSplit({ state }, 5);
		expect(splitOfferAt(state.doc, 5)).toMatchObject({ pos: 5 });
		expect(splitOfferAt(state.doc, 6)).toBeNull();
		dropSplitOffer();
	});

	test("the next document change hides it", () => {
		const state = stateOf();
		offerSplit({ state }, 5);
		const next = state.apply(state.tr.insert(0, paragraph("typed")));
		expect(splitOfferAt(next.doc, 5)).toBeNull();
		dropSplitOffer();
	});

	test("an item offer carries its index for Move out", () => {
		const state = stateOf();
		offerSplit({ state }, 5, 2);
		expect(splitOfferAt(state.doc, 5)?.index).toBe(2);
		dropSplitOffer();
		expect(splitOfferAt(state.doc, 5)).toBeNull();
	});

	test("it drops itself when the time is up", async () => {
		const state = stateOf();
		offerSplit({ state }, 5, undefined, 5);
		await Bun.sleep(30);
		expect(splitOfferAt(state.doc, 5)).toBeNull();
	});
});
