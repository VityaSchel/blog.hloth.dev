import { afterEach, describe, expect, test } from "bun:test";
import { undo, undoDepth } from "prosemirror-history";
import type { Transaction } from "prosemirror-state";
import "./svelte-runes";
import { itemCaption } from "../src/ui/content/item-caption";
import { items } from "./carousel-caption-fixture";
import { body } from "./carousel-fixture";
import { GRID, opened } from "./gallery-caption-fixture";

const { createFieldDraft } =
	await import("../src/ui/inspector/fields/field-draft.svelte");

const manualClock = () => {
	let due: (() => void) | null = null;
	return {
		clock: {
			set: (run: () => void) => (due = run),
			clear: () => void (due = null),
		},
		advance: () => {
			const run = due;
			due = null;
			run?.();
		},
	};
};

const made: { dispose: () => void }[] = [];
afterEach(() => {
	for (const draft of made.splice(0)) draft.dispose();
});

const session = (index = 0) => {
	const { baseline, state } = opened();
	const host = {
		state,
		dispatch(tr: Transaction) {
			host.state = host.state.apply(tr);
		},
	};
	const pos = items(state.doc, "gallery")[index]!;
	const writer = itemCaption(host, pos, index);
	const time = manualClock();
	const draft = createFieldDraft({
		read: () => writer.read().value,
		commit: (value, target) => writer.commit(value, target ?? host),
		history: () => host,
		clock: time.clock,
	});
	made.push(draft);
	const type = (value: string) => {
		draft.input(value);
		time.advance();
	};
	return {
		baseline,
		host,
		draft,
		type,
		written: () => body(host.state, baseline),
	};
};

describe("one caption session is one undo step", () => {
	test("typing in bursts, clearing and typing again undo together", () => {
		const { host, draft, type, written } = session();
		draft.focus();
		type("First");
		type("");
		type("Second [link](https://example.org)");
		draft.blur();
		expect(written()).toBe(
			GRID.replace(
				'\t<Image src={one} alt="Cell" />',
				'\t<Image src={one} alt="Cell">\n\t\tSecond [link](https://example.org)\n\t</Image>',
			),
		);
		expect(undoDepth(host.state)).toBe(1);
		undo(host.state, host.dispatch.bind(host));
		expect(written()).toBe(GRID);
	});

	test("the field keeps what was typed while the doc holds its meaning", () => {
		const { draft, type, written } = session();
		draft.focus();
		type("*it*");
		expect(draft.value).toBe("*it*");
		type("*it* more");
		draft.blur();
		expect(draft.value).toBe("*it* more");
		expect(written()).toContain("\t\t_it_ more\n");
	});

	test("focus and blur with nothing typed write nothing", () => {
		const { host, draft, written } = session(2);
		draft.focus();
		draft.blur();
		expect(draft.value).toBe("Kept caption");
		expect(undoDepth(host.state)).toBe(0);
		expect(written()).toBe(GRID);
	});
});
