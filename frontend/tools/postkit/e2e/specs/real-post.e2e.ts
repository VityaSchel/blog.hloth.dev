import { expect, test } from "@playwright/test";
import { settleFrames, snapshot, waitForSaved } from "../helpers/editor";
import {
	readRealPost,
	resetRealPost,
	openRealPost,
} from "../helpers/real-post";
import {
	caretInChrome,
	caretInside,
	chromePoint,
	componentRoots,
	wordPoint,
} from "../helpers/components";
import { caretAtWordEdge, joinRuns } from "../helpers/joins";
import {
	NO_OP_SHORTCUTS,
	PAYWALL_BLOCK,
	SLOTS,
	componentRange,
	expectRichLinkCard,
	paywall,
	pressAll,
	selectPaywall,
} from "../helpers/paywall";
import { typedAfterComponent } from "../helpers/typed-after";

test.describe("real post · locked chrome", () => {
	test.beforeEach(async ({ page }) => {
		await openRealPost(page);
	});

	test.afterEach(({ page }) => resetRealPost(page));

	test("a · the paywall chrome refuses a caret and selects the block", async ({
		page,
	}) => {
		const beforeDom = await paywall(page).textContent();
		const beforeDoc = await snapshot(page);
		const beforeFile = await readRealPost();
		await selectPaywall(page);
		await page.keyboard.type("x");
		await settleFrames(page);
		expect(await paywall(page).textContent()).toBe(beforeDom);
		expect(await typedAfterComponent(page)).toEqual({
			component: "Attachments",
			text: "x",
		});
		await page.keyboard.press("ControlOrMeta+z");
		await settleFrames(page);
		expect((await snapshot(page)).hash).toBe(beforeDoc.hash);
		expect(await readRealPost()).toBe(beforeFile);
	});

	test("b · every component locks its chrome", async ({ page }) => {
		const roots = componentRoots(page);
		const total = await roots.count();
		expect(total).toBeGreaterThan(5);
		const checked: string[] = [];
		for (let index = 0; index < total; index += 1) {
			const root = roots.nth(index);
			await root.scrollIntoViewIfNeeded();
			const spot = await chromePoint(root);
			if (!spot) continue;
			await page.mouse.click(spot.x, spot.y);
			await settleFrames(page);
			const name = await root.getAttribute("data-component");
			expect({ name, caret: await caretInChrome(page) }).toEqual({
				name,
				caret: false,
			});
			checked.push(`${name}:${spot.text}`);
		}
		expect(checked.length).toBeGreaterThanOrEqual(5);
		expect(checked.join(" ")).toContain("Attachments");
	});

	test("c · editable slots still take a caret", async ({ page }) => {
		for (const slot of SLOTS) {
			const target = page
				.locator(`.postkit-content ${slot.css}`)
				.filter({ hasText: slot.text })
				.first();
			await target.scrollIntoViewIfNeeded();
			const point = await wordPoint(target, slot.text);
			expect(point, slot.label).not.toBeNull();
			await page.mouse.click(point!.x, point!.y);
			await settleFrames(page);
			expect({ slot: slot.label, inside: await caretInside(target) }).toEqual({
				slot: slot.label,
				inside: true,
			});
			expect({
				slot: slot.label,
				type: (await snapshot(page)).selection.type,
			}).toEqual({ slot: slot.label, type: "text" });
		}
	});
	test("d · shortcuts are no-ops and Enter escapes below the component", async ({
		page,
	}) => {
		const beforeDom = await paywall(page).textContent();
		const beforeDoc = await snapshot(page);
		const beforeFile = await readRealPost();
		const range = await selectPaywall(page);
		await pressAll(page, NO_OP_SHORTCUTS);
		await page.keyboard.type("xyz");
		await settleFrames(page);
		expect(await typedAfterComponent(page)).toEqual({
			component: "Attachments",
			text: "xyz",
		});
		await page.keyboard.press("ControlOrMeta+z");
		await settleFrames(page);
		const held = await snapshot(page);
		expect(held.selection).toMatchObject(range);
		expect(held.hash).toBe(beforeDoc.hash);
		await pressAll(page, ["Enter"]);
		const escaped = await snapshot(page);
		expect(escaped.selection).toEqual({
			type: "text",
			from: range.to + 1,
			to: range.to + 1,
		});
		expect(await componentRange(page, "Attachments")).toEqual(range);
		expect(await paywall(page).textContent()).toBe(beforeDom);
		await pressAll(page, ["Backspace"]);
		const back = await snapshot(page);
		expect(back.hash).toBe(beforeDoc.hash);
		expect(back.selection).toEqual({ type: "node", ...range });
		await waitForSaved(page);
		expect(await readRealPost()).toBe(beforeFile);
	});

	test("i · a caret at a slot edge selects components instead of joining", async ({
		page,
	}) => {
		const beforeFile = await readRealPost();
		const { hash } = await snapshot(page);
		const before = await componentRange(page, "Callout", "test");
		const silly = await componentRange(page, "Callout", "силли кет");
		const between = await componentRange(page, "Attachments");
		for (const run of joinRuns(before, silly, between)) {
			await caretAtWordEdge(page, run);
			await pressAll(page, run.keys);
			const after = await snapshot(page);
			expect({ keys: run.keys, ...after.selection, hash: after.hash }).toEqual({
				keys: run.keys,
				...run.expected,
				hash,
			});
		}
		await waitForSaved(page);
		expect(await readRealPost()).toBe(beforeFile);
	});

	for (const [id, key] of [
		["e", "Backspace"],
		["f", "Delete"],
	] as const)
		test(`${id} · ${key} removes exactly the locked component`, async ({
			page,
		}) => {
			const beforeFile = await readRealPost();
			expect(beforeFile).toContain(PAYWALL_BLOCK);
			await selectPaywall(page);
			await page.keyboard.press(key);
			await settleFrames(page);
			await waitForSaved(page);
			await expect
				.poll(() => readRealPost(), { timeout: 10_000 })
				.toBe(beforeFile.replace(PAYWALL_BLOCK, ""));
		});

	test("g · the rich link shows locked chrome carrying its url", async ({
		page,
	}) => {
		await expectRichLinkCard(page, "example.org");
	});

	test("h · a failing rich link preview keeps a locked card with its url", async ({
		page,
	}) => {
		await page.addInitScript(() => {
			window.fetch = new Proxy(window.fetch, {
				apply: (target, self, args: Parameters<typeof fetch>) =>
					String(args[0]).includes("/_editor/render")
						? Promise.resolve(Response.json({ results: {} }))
						: Reflect.apply(target, self, args),
			});
		});
		await openRealPost(page);
		const link = await expectRichLinkCard(page, "https://example.org");
		await expect(link).toHaveClass(/is-failed/);
	});
});
