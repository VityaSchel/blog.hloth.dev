import { expect, test } from "@playwright/test";
import { gotoPage } from "../helpers/page-source";
import { copyFile } from "node:fs/promises";
import path from "node:path";
import { scrollThrough, waitForSaved } from "../helpers/editor";
import {
	readRealPost,
	realDirectory,
	realSlug,
	realSource,
	writeRealPost,
	openRealPost,
	resetRealPost,
} from "../helpers/real-post";
import {
	diffShapes,
	EDITOR_SURFACE,
	openRendered,
	PAGE_SURFACE,
	shapes,
} from "../helpers/parity";
import {
	CLIP,
	FAILING,
	PARITY_COMPONENTS,
	parityCases,
	paritySection,
	SENTINEL,
	splitCases,
} from "../helpers/parity-matrix";
import {
	applySteps,
	instance,
	openInspector,
	parityMedia,
	replaceInlineEmoji,
	settleMedia,
} from "../helpers/parity-driver";
import { componentSpec } from "blog.hloth.dev-shared/src/component-specs";
import {
	caseOrigins,
	pitchMismatches,
	positionMismatches,
} from "../helpers/parity-positions";
import { savedEmojiMismatches, savedMismatches } from "../helpers/parity-saved";

test.describe.configure({ timeout: 240_000 });

test.beforeAll(async () => {
	await copyFile(await parityMedia("clip"), path.join(realDirectory, CLIP));
});

test.afterEach(({ page }) => resetRealPost(page));

const openingTag = (source: string, name: string, index: number) => {
	const body = source.slice(source.indexOf(SENTINEL));
	const tags = body.match(new RegExp(`<${name}\\b[^>]*>`, "g")) ?? [];
	return tags[index] ?? "∅";
};

for (const component of PARITY_COMPONENTS)
	test(`i · every ${component} option renders the same in the editor and on the page`, async ({
		page,
		context,
	}) => {
		const cases = parityCases(component);
		const spec = componentSpec(component)!;
		await writeRealPost(`${await realSource()}\n${paritySection(cases)}\n`);
		await openRealPost(page);
		for (const [index, entry] of cases.entries()) {
			if (!entry.steps.length) continue;
			const target = await instance(page, component, index);
			const [first] = entry.steps;
			if (spec.inline && first.kind === "emoji")
				await replaceInlineEmoji(page, target, first.code);
			else {
				const inspector = await openInspector(page, target, spec.label);
				await applySteps(page, inspector, entry.steps);
				await page.keyboard.press("Escape");
			}
		}
		await waitForSaved(page);
		await scrollThrough(page);
		await settleMedia(page);
		const source = await readRealPost();
		const editorNodes = await shapes(page, {
			...EDITOR_SURFACE,
			after: SENTINEL,
		});
		const rendered = await openRendered(context, realSlug);
		await settleMedia(rendered);
		const pageNodes = await shapes(rendered, {
			...PAGE_SURFACE,
			after: SENTINEL,
		});
		await rendered.close();
		const editor = splitCases(editorNodes);
		const onPage = splitCases(pageNodes);
		const origins = [caseOrigins(editorNodes), caseOrigins(pageNodes)] as const;
		expect(editor.length, "editor case count").toBe(cases.length);
		expect(onPage.length, "page case count").toBe(cases.length);
		const rows = cases.map((entry, index) => ({
			...entry,
			tag: openingTag(source, component, index),
			mismatches: [
				...diffShapes(editor[index], onPage[index]),
				...positionMismatches(editor[index], onPage[index] ?? [], [
					origins[0][index],
					origins[1][index],
				]),
			],
		}));
		for (const row of rows)
			console.log(
				`[parity] ${row.component} | ${row.prop} | ${row.value} | ${row.tag} | ${row.mismatches.length}`,
				...row.mismatches.slice(0, 6).map((line) => `\n    ${line}`),
			);
		console.log(
			`[parity] ${component}: ${rows.length} cases, ${rows.filter((row) => !row.mismatches.length).length} identical`,
		);
		expect({
			render: rows.flatMap((row) => row.mismatches),
			pitch: pitchMismatches(...origins),
			saved: spec.inline
				? savedEmojiMismatches(source, cases)
				: savedMismatches(source, component, cases),
		}).toEqual({ render: [], pitch: [], saved: [] });
	});

for (const failure of FAILING)
	test(`i · ${failure.component} with ${failure.prop} ${failure.value} fails the same way in the editor and on the page`, async ({
		page,
		context,
	}) => {
		const spec = componentSpec(failure.component)!;
		const label = spec.props.find((prop) => prop.name === failure.prop)!.label;
		const cases = parityCases(failure.component).slice(0, 1);
		await writeRealPost(`${await realSource()}\n${paritySection(cases)}\n`);
		await openRealPost(page);
		const target = await instance(page, failure.component, 0);
		const inspector = await openInspector(page, target, spec.label);
		await applySteps(page, inspector, [{ kind: "text", label, value: "" }]);
		await page.keyboard.press("Escape");
		await waitForSaved(page);
		expect(await target.getAttribute("class")).toContain("is-failed");
		expect(await target.getAttribute("data-error")).toContain(failure.message);
		await page.evaluate(() => {
			const store = window as unknown as Record<string, string>;
			store.postkitOverlay = "";
			new MutationObserver((records) => {
				for (const node of records.flatMap((record) =>
					Array.from(record.addedNodes),
				))
					if (
						node instanceof Element &&
						node.localName === "vite-error-overlay"
					)
						store.postkitOverlay += node.shadowRoot?.textContent ?? "";
			}).observe(document, { childList: true, subtree: true });
		});
		const rendered = await context.newPage();
		await gotoPage(rendered, realSlug);
		await expect
			.poll(() =>
				page.evaluate(
					() => (window as unknown as Record<string, string>).postkitOverlay,
				),
			)
			.toContain(failure.message);
		await expect(rendered.locator(PAGE_SURFACE.root)).toHaveCount(0);
	});
