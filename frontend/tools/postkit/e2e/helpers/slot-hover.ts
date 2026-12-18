import { expect, type Page } from "@playwright/test";
import { settleFrames, waitForRenders } from "./editor";

const SLOTTED = ["Image", "Callout", "Attachments"]
	.map(
		(name) => `.postkit-content .postkit-component[data-component="${name}"]`,
	)
	.join(", ");

type Spot = { label: string; x: number; y: number };

type SlotHover = {
	label: string;
	count: number;
	self: boolean;
	offset: number;
};

const spotsOf = (page: Page, index: number) =>
	page.evaluate(
		([selector, at]) => {
			const element = document.querySelectorAll(selector)[at];
			const wrapper = element.parentElement?.closest(
				'[data-component="Panorama"], [data-component="Carousel"]',
			);
			const media = wrapper?.querySelectorAll("[data-component]").length;
			if (media === 1) return [];
			element.scrollIntoView({ block: "center" });
			const name = element.getAttribute("data-component");
			const box = element.getBoundingClientRect();
			const slot = Array.from(
				element.querySelectorAll("[data-postkit-slot]"),
			).find(
				(node) => node.parentElement?.closest(".postkit-component") === element,
			);
			const inner = slot?.getBoundingClientRect();
			const first = slot?.firstElementChild?.getBoundingClientRect();
			const picture =
				name === "Image"
					? element.querySelector("img")?.getBoundingClientRect()
					: undefined;
			const middle = first ? first.top + first.height / 2 : box.top + 20;
			const spots = [
				{ label: "top", x: box.left + 60, y: box.top + 4 },
				{ label: "bottom", x: box.left + 60, y: box.bottom - 4 },
				{ label: "right", x: box.right - 6, y: middle },
				...(picture
					? [
							{ label: "above picture", x: box.left + 60, y: picture.top - 6 },
							{
								label: "below picture",
								x: box.left + 60,
								y: picture.bottom + 6,
							},
						]
					: []),
			];
			return spots
				.filter(({ x, y }) => {
					const hit = document.elementFromPoint(x, y);
					const outside =
						!inner ||
						y < inner.top ||
						y > inner.bottom ||
						x > (first ?? inner).right;
					return hit && element.contains(hit) && outside;
				})
				.map((spot) => ({ ...spot, label: `${name}#${at} ${spot.label}` }));
		},
		[SLOTTED, index] as const,
	);

const layoutOf = (page: Page, index: number) =>
	page.evaluate(
		([selector, at]) => {
			const element = document.querySelectorAll(selector)[at];
			element.scrollIntoView({ block: "center" });
			const images = Array.from(element.querySelectorAll("img"));
			return JSON.stringify({
				box: element.getBoundingClientRect(),
				pending: element.classList.contains("is-pending"),
				loaded: images.every((image) => image.complete),
			});
		},
		[SLOTTED, index] as const,
	);

const settleLayout = (page: Page, index: number) =>
	expect
		.poll(
			async () => {
				await waitForRenders(page);
				const before = await layoutOf(page, index);
				await settleFrames(page);
				const after = await layoutOf(page, index);
				return before === after && !JSON.parse(after).pending
					? JSON.parse(after).loaded
					: false;
			},
			{ timeout: 15_000 },
		)
		.toBe(true);

const verdictAt = (page: Page, index: number, label: string) =>
	page.evaluate(
		([selector, at, name]) => {
			const element = document.querySelectorAll(selector)[at];
			const handles = Array.from(
				document.querySelectorAll<HTMLElement>("[data-postkit-handle]"),
			);
			const handle = handles[0];
			const pos = Number(handle?.dataset.postkitHandle);
			const painted = [element, ...Array.from(element.querySelectorAll("*"))]
				.filter((node) => {
					const style = getComputedStyle(node);
					return (
						node.getBoundingClientRect().height > 0 &&
						(/^(IMG|IFRAME|VIDEO|TABLE)$/.test(node.tagName) ||
							parseFloat(style.borderTopWidth) > 0 ||
							!/^(transparent|rgba\(0, 0, 0, 0\))$/.test(style.backgroundColor))
					);
				})
				.map((node) => node.getBoundingClientRect().top);
			const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
			const range = document.createRange();
			for (let node = walker.nextNode(); node; node = walker.nextNode()) {
				if (!node.textContent?.trim()) continue;
				range.selectNodeContents(node);
				const line = Array.from(range.getClientRects()).find(
					(rect) => rect.height > 0,
				);
				if (line) {
					painted.push(line.top);
					break;
				}
			}
			const top = handle?.getBoundingClientRect().top ?? NaN;
			return {
				label: name,
				count: handles.length,
				self: window.__postkit!.view.nodeDOM(pos) === element,
				offset: Math.round((top - Math.min(...painted)) * 10) / 10,
			};
		},
		[SLOTTED, index, label] as const,
	);

export const probeSlotPadding = async (page: Page) => {
	const total = await page.locator(SLOTTED).count();
	const results: SlotHover[] = [];
	for (let index = 0; index < total; index += 1) {
		await settleLayout(page, index);
		const spots: Spot[] = await spotsOf(page, index);
		await settleFrames(page);
		for (const spot of spots) {
			await page.mouse.move(spot.x, spot.y);
			await settleFrames(page);
			results.push(await verdictAt(page, index, spot.label));
		}
	}
	const misses = results.filter(
		(hover) => hover.count !== 1 || !hover.self || Math.abs(hover.offset) > 1,
	);
	return { hovers: results.length, misses };
};
