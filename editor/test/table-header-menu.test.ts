import { afterEach, describe, expect, test } from "bun:test";
import { blockMenuModel } from "../src/chrome/block-actions";
import { runBlockAction } from "../src/chrome/block-menu-run";
import { byName, find } from "./doc-fixture";
import { destroyViews, HEADLESS, mount, NAMED } from "./table-header-fixture";

afterEach(destroyViews);

const HANDLERS = {
	oninsert: () => undefined,
	onsettings: () => undefined,
	onsource: () => undefined,
	onaddmedia: () => undefined,
	oncaption: () => undefined,
};

describe("the Header row switch in the table's block menu", () => {
	test("the table's block menu shows the switch with its state", () => {
		for (const [source, checked] of [
			[NAMED, true],
			[HEADLESS, false],
		] as const) {
			const { view, at } = mount(source);
			const row = blockMenuModel(view.state, { kind: "block", pos: at() })
				.groups.flat()
				.find(({ id }) => id === "block.headerRow");
			expect(row).toMatchObject({
				label: "Header row",
				enabled: true,
				checked,
			});
		}
	});

	test("running it switches the header off and on with exact bytes", () => {
		const { view, at, bytes } = mount(NAMED);
		const run = () =>
			runBlockAction(
				view,
				{ kind: "block", pos: at() },
				"block.headerRow",
				HANDLERS,
			);
		run();
		expect(bytes()).toBe(HEADLESS);
		run();
		expect(bytes()).toBe(NAMED);
	});

	test("only tables get the switch", () => {
		const { view } = mount(NAMED);
		const pos = find(view.state.doc, byName("paragraph"));
		expect(view.state.doc.nodeAt(pos)?.textContent).toBe("Before.");
		const rows = blockMenuModel(view.state, { kind: "block", pos })
			.groups.flat()
			.map(({ id }) => id);
		expect(rows).not.toContain("block.headerRow");
	});
});
