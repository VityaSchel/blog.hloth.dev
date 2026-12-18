import type { Locator, Page } from "@playwright/test";
import { copyFile } from "node:fs/promises";
import path from "node:path";
import { realDirectory, realSource, writeRealPost } from "./real-post";
import { parityMedia } from "./parity-driver";
import { CLIP } from "./parity-matrix";
import { DRAG_SENTINEL } from "./drag";
import { componentNamed, wordPoint } from "./components";
import { renderableSource } from "./visual-source";
import { quiesce } from "./settle";

const FIXTURE = `
import dragClip from "./${CLIP}";

<Video src={dragClip} alt="Drag video" />

<Panorama>
  <Image src={placeholder1} alt="Drag panorama" />
</Panorama>

${DRAG_SENTINEL}

Drag anchor paragraph.

<Callout icon="smarty">Drag callout text</Callout>

<Callout icon="jojo">Drag second callout</Callout>

<Image src={placeholder1} alt="Drag image">
  Drag caption
</Image>

<Embed url="https://example.org" service="Example" />

<RichLink url="https://example.org" />

<Carousel>
  <Image src={placeholder1} alt="Drag carousel one" />
  <Image src={placeholder1} alt="Drag carousel two" />
</Carousel>

<Attachments>
  - [Drag file](https://example.org/file.zip)
</Attachments>

- Drag fruit
- Drag dairy
- Drag milk

1. Drag first
2. Drag second

> Drag quoted line.

\`\`\`
drag code
\`\`\`

| Drag head | Col |
| --------- | --- |
| Drag cell | x   |

Drag tail paragraph.

Drag **strong** words.
`;

export const writeDragFixture = async () => {
	await copyFile(await parityMedia("clip"), path.join(realDirectory, CLIP));
	const { source } = renderableSource(await realSource());
	await writeRealPost(`${source.trimEnd()}\n${FIXTURE}`);
};

const content = (page: Page) => page.locator(".postkit-content");

export const DRAG_COMPONENTS = [
	"Callout",
	"Image",
	"Embed",
	"RichLink",
	"Carousel",
	"Attachments",
	"Video",
	"Panorama",
] as const;

export type DragComponent = (typeof DRAG_COMPONENTS)[number];

export const componentBlock = (page: Page, name: DragComponent): Locator => {
	switch (name) {
		case "Callout":
			return componentNamed(page, name).filter({
				hasText: "Drag callout text",
			});
		case "Image":
			return componentNamed(page, name).filter({
				has: page.locator('img[alt="Drag image"]'),
			});
		case "Attachments":
			return componentNamed(page, name).filter({ hasText: "Drag file" });
		default:
			return componentNamed(page, name).last();
	}
};

export const secondCallout = (page: Page) =>
	componentNamed(page, "Callout").filter({ hasText: "Drag second callout" });

export const nestedCallout = (page: Page) =>
	componentNamed(page, "Callout").filter({ hasText: "Thrtant information." });

export const paragraph = (page: Page, text: string) =>
	content(page).locator("p", { hasText: text }).first();

export const listItem = (page: Page, text: string) =>
	content(page).locator("li", { hasText: text }).last();

export const CONTAINER_TARGETS = {
	list: (page: Page) => content(page).locator("ul", { hasText: "Drag dairy" }),
	quote: (page: Page) =>
		content(page).locator("blockquote", { hasText: "Drag quoted line" }),
	code: (page: Page) => content(page).locator("pre", { hasText: "drag code" }),
	cell: (page: Page) =>
		content(page).locator("td, th", { hasText: "Drag cell" }),
	item: (page: Page) => content(page).locator("li", { hasText: "Drag second" }),
};

export const showFixture = (page: Page) =>
	page.evaluate((sentinel) => {
		const heading = Array.from(
			document.querySelectorAll(".postkit-content > p"),
		).find((element) => element.textContent?.trim() === sentinel);
		if (!heading) throw new Error("no drag fixture sentinel");
		window.scrollTo(0, heading.getBoundingClientRect().top + scrollY - 40);
	}, DRAG_SENTINEL);

export const between = (source: string, first: string, second: string) => {
	const start = source.indexOf(first);
	const end = source.indexOf(second, start);
	return start < 0 || end < 0 ? null : source.slice(start, end + second.length);
};

const selectWord = (target: Locator, word: string) =>
	target.evaluate((element, needle) => {
		const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
		for (let node = walker.nextNode(); node; node = walker.nextNode()) {
			const index = (node as Text).data.indexOf(needle);
			if (index < 0) continue;
			const range = document.createRange();
			range.setStart(node, index);
			range.setEnd(node, index + needle.length);
			getSelection()?.removeAllRanges();
			getSelection()?.addRange(range);
			return;
		}
	}, word);

export const dragWord = async (
	from: Locator,
	word: string,
	to: Locator,
	anchor: string,
) => {
	const page = from.page();
	await selectWord(from, word);
	await quiesce(page);
	const start = (await wordPoint(from, word))!;
	const end = (await wordPoint(to, anchor))!;
	const transfer = await page.evaluateHandle(() => new DataTransfer());
	const at = (point: { x: number; y: number }) => ({
		dataTransfer: transfer,
		clientX: point.x,
		clientY: point.y,
	});
	const drop = { x: end.x + 24, y: end.y };
	await from.locator("strong").dispatchEvent("dragstart", at(start));
	await to.dispatchEvent("dragover", at(drop));
	await to.dispatchEvent("drop", at(drop));
	await to.dispatchEvent("dragend", at(drop));
};
