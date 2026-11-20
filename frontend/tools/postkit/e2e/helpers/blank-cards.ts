import { expect, type Locator, type Page } from "@playwright/test";
import { settleFrames, syncSelection } from "./editor";
import { PLACEHOLDERS, type Placeholder } from "./placeholders";
import { armChooser } from "./file-chooser";

export const NO_ALT: Placeholder = {
	name: "image-alt",
	kind: "settings",
	title: "Image",
	action: "Open settings",
	settings: "Image settings",
	field: "alt",
	source: "<Image src={imga47d9fb73} />",
	locate: (page) =>
		page
			.locator(
				'.postkit-content > .is-blank[data-component="Image"]:has([data-blank-card=settings])',
			)
			.last(),
};

export const OWN_BLANKS: Placeholder[] = [
	{
		...PLACEHOLDERS[0],
		name: "own-embed",
		locate: (page) =>
			page
				.locator(
					'.postkit-content .postkit-component.is-blank[data-component="Embed"]',
				)
				.first(),
	},
	{
		...PLACEHOLDERS[5],
		name: "own-carousel",
		locate: (page) =>
			page
				.locator(
					'.postkit-content [data-component="Carousel"] .postkit-component.is-blank',
				)
				.first(),
	},
];

export const cardOf = (target: Locator) => target.locator("[data-blank-card]");

export const selectedOn = (target: Locator) =>
	target.evaluate((element) => {
		const { view } = window.__postkit!;
		const { selection } = view.state;
		const { type } = selection.toJSON() as { type: string };
		const dom = view.nodeDOM(selection.from);
		return type === "node" && dom instanceof Element && dom.contains(element);
	});

export const gapCursorInside = (target: Locator) =>
	target.evaluate((element) => {
		const { view } = window.__postkit!;
		const root = element.closest(".postkit-component") ?? element;
		const base = Object.getPrototypeOf(view.state.selection.constructor) as {
			fromJSON: (doc: unknown, json: object) => typeof view.state.selection;
		};
		view.focus();
		view.dispatch(
			view.state.tr.setSelection(
				base.fromJSON(view.state.doc, {
					type: "gapcursor",
					pos: view.posAtDOM(root, 0),
				}),
			),
		);
		return (view.state.selection.toJSON() as { type: string }).type;
	});

export const hintVisibility = (target: Locator) =>
	target
		.locator("[data-blank-hint]")
		.evaluate((element) => getComputedStyle(element).visibility);

export const centerBlank = async (page: Page, placeholder: Placeholder) => {
	const target = placeholder.locate(page);
	await target.evaluate((element) =>
		element.scrollIntoView({ block: "center" }),
	);
	await page.mouse.move(2, 2);
	await settleFrames(page);
	return target;
};

export const selectByBody = async (page: Page, target: Locator) => {
	await cardOf(target).locator("[data-slot=empty-description]").click();
	await syncSelection(page);
	expect(await selectedOn(target)).toBe(true);
};

const focusedId = (page: Page) =>
	page.evaluate(() => {
		const active = document.activeElement;
		const field = active?.closest(
			"[aria-labelledby$='-label'][data-asset-field]",
		);
		return field
			? field.getAttribute("aria-labelledby")!.replace(/-label$/, "")
			: (active?.id ?? "");
	});

export const expectSettings = async (page: Page, placeholder: Placeholder) => {
	await expect(
		page.getByRole("dialog", { name: placeholder.settings }),
	).toBeVisible();
	await expect
		.poll(() => focusedId(page))
		.toBe(`postkit-field-${placeholder.field}`);
};

export const leaveSettings = async (page: Page, placeholder: Placeholder) => {
	const dialog = page.getByRole("dialog", { name: placeholder.settings });
	await page.keyboard.press("Escape");
	await expect(dialog, `Escape closes ${placeholder.settings}`).toBeHidden();
	await settleFrames(page);
};

export const leaveItemList = async (page: Page) => {
	const panel = page.locator("[data-postkit-inspector]");
	const focusedIn = () =>
		panel.evaluateAll((roots) =>
			roots.some((root) => root.contains(document.activeElement)),
		);
	await expect
		.poll(focusedIn, "the first Esc goes back to the list")
		.toBe(true);
	await page.keyboard.press("Escape");
	await expect.poll(focusedIn, "the second Esc closes the panel").toBe(false);
	await settleFrames(page);
};

export const escapeKnown = (placeholder: Placeholder) =>
	placeholder.field === "url";

export const expectMainAction = async (
	page: Page,
	placeholder: Placeholder,
	press: () => Promise<void>,
) => {
	if (placeholder.kind === "settings") {
		await press();
		return expectSettings(page, placeholder);
	}
	if (placeholder.field === "url") {
		await press();
		await expect
			.poll(() =>
				page.evaluate(
					() =>
						document.activeElement?.closest("[data-blank-card]") !== null &&
						document.activeElement?.tagName === "INPUT",
				),
			)
			.toBe(true);
		return page.keyboard.press("Escape");
	}
	const { picked: chooser } = await armChooser(page);
	await press();
	const picked = await chooser;
	expect(picked.isMultiple(), placeholder.name).toBe(
		placeholder.kind === "image" || placeholder.kind === "carousel",
	);
	await picked.setFiles([]);
};

export const centered = (card: Locator) =>
	card.evaluate((element) => {
		const box = element.getBoundingClientRect();
		const middle = box.left + box.width / 2;
		const parts = element.querySelectorAll(
			"[data-slot=empty-header], [data-slot=empty-content], [data-blank-hint]",
		);
		return Math.max(
			...Array.from(parts, (part) => {
				const rect = part.getBoundingClientRect();
				return Math.abs(rect.left + rect.width / 2 - middle);
			}),
		);
	});
