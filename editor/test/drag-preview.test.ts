import "./dom";
import { afterEach, describe, expect, test } from "bun:test";
import { dragPreview, dropMarker } from "../src/media/drag-preview";

const item = (src: string) => {
	const figure = document.createElement("figure");
	const image = document.createElement("img");
	image.src = src;
	figure.append(image);
	document.body.append(figure);
	return figure;
};

afterEach(() => document.body.replaceChildren());

describe("the item drag preview", () => {
	test("one item shows one card and no count", () => {
		const preview = dragPreview([item("https://example.org/a.avif")]);
		const root = document.querySelector<HTMLElement>(
			"[data-postkit-item-preview]",
		)!;
		expect(root.dataset.postkitItemPreview).toBe("1");
		expect(root.getAttribute("aria-hidden")).toBe("true");
		expect(root.className).toContain("pointer-events-none");
		expect(root.textContent).toBe("");
		preview.move(100, 50);
		expect(root.style.transform).toBe("translate(108px, 58px)");
		preview.remove();
		expect(document.querySelector("[data-postkit-item-preview]")).toBeNull();
	});

	test("several items stack at most three cards and say how many", () => {
		const items = ["a", "b", "c", "d"].map((name) =>
			item(`https://example.org/${name}.avif`),
		);
		dragPreview(items);
		const root = document.querySelector<HTMLElement>(
			"[data-postkit-item-preview]",
		)!;
		expect(root.dataset.postkitItemPreview).toBe("4");
		expect(root.querySelectorAll("div")).toHaveLength(3);
		expect(root.textContent).toBe("4 items");
	});

	test("the drop marker follows the spot and goes away", () => {
		const marker = dropMarker();
		marker.show({ x: 10, top: 20, height: 30 });
		const line = document.querySelector<HTMLElement>(
			".postkit-carousel-marker",
		)!;
		expect([line.style.left, line.style.top, line.style.height]).toEqual([
			"10px",
			"20px",
			"30px",
		]);
		marker.show(null);
		expect(document.querySelector(".postkit-carousel-marker")).toBeNull();
		marker.show({ x: 1, top: 2, height: 3 });
		marker.remove();
		expect(document.querySelector(".postkit-carousel-marker")).toBeNull();
	});
});
