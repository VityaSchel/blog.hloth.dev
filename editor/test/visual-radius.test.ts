import { describe, expect, test } from "bun:test";
import "./dom";
import { applyVisualRadius, visualRoot } from "../src/nodeviews/visual-radius";

const component = (name: string, html: string, rootStyle = "") => {
	const dom = document.createElement(name === "Callout" ? "div" : "figure");
	dom.className = "postkit-component";
	dom.dataset.component = name;
	if (rootStyle) dom.setAttribute("style", rootStyle);
	dom.innerHTML = html;
	document.body.append(dom);
	return dom;
};

const FIXTURES = [
	{
		kind: "Image",
		html: '<div class="flex"><div class="img-container" style="border-radius: 8px"><img alt=""></div></div>',
		radius: 8,
	},
	{
		kind: "Image, padded background",
		name: "Image",
		html: '<div class="img-with-background" style="border-radius: 24px"><div class="img-container" style="border-radius: 8px"><img alt=""></div></div>',
		radius: 24,
	},
	{
		kind: "Rich link",
		name: "RichLink",
		html: '<a class="box-shadow rich-link" style="border-radius: 6px">Link</a>',
		radius: 6,
	},
	{
		kind: "Callout",
		name: "Callout",
		html: "<span>🙂</span><div>Text</div>",
		rootStyle: "border-radius: 10px",
		radius: 10,
	},
	{
		kind: "Video",
		html: '<video style="border-radius: 12px"></video>',
		radius: 12,
	},
	{
		kind: "Embed",
		html: '<div class="gate" style="border-radius: 8px">Load</div><figcaption></figcaption>',
		radius: 8,
	},
	{
		kind: "Embed, captioned Spotify card",
		name: "Embed",
		html: '<div data-island><figure><div class="card" style="border-radius: 12px">Track</div></figure></div><figcaption><p>A song</p></figcaption>',
		radius: 12,
	},
];

describe("visual-radius reads the radius from the visual root", () => {
	for (const { kind, name, html, rootStyle, radius } of FIXTURES)
		test(`${kind}: --postkit-r is ${radius}px`, () => {
			const dom = component(name ?? kind, html, rootStyle);
			expect(applyVisualRadius(dom)).toBe(radius);
			expect(dom.style.getPropertyValue("--postkit-r")).toBe(`${radius}px`);
			dom.remove();
		});

	test("the visual root is marked once, and a re-render moves the mark", () => {
		const dom = component("Image", FIXTURES[1].html);
		applyVisualRadius(dom);
		expect(dom.querySelectorAll("[data-postkit-visual]").length).toBe(1);
		expect(
			dom
				.querySelector(".img-with-background")
				?.hasAttribute("data-postkit-visual"),
		).toBe(true);
		dom.innerHTML = FIXTURES[0].html;
		applyVisualRadius(dom);
		expect(dom.querySelector("[data-postkit-visual]")?.className).toBe(
			"img-container",
		);
		dom.remove();
	});

	test("an embed's ring is the player's box, never its caption", () => {
		for (const fixture of FIXTURES.filter(
			({ name, kind }) => (name ?? kind) === "Embed",
		)) {
			const dom = component("Embed", fixture.html);
			applyVisualRadius(dom);
			const marked = dom.querySelectorAll("[data-postkit-visual]");
			expect(marked.length).toBe(1);
			expect(marked[0]!.className).toMatch(/^(gate|card)$/);
			expect(
				dom.querySelector("figcaption")?.closest("[data-postkit-visual]"),
			).toBeNull();
			dom.remove();
		}
	});

	test("a kind without a visual root clears --postkit-r", () => {
		const dom = component("Attachments", "<div></div>", "--postkit-r: 8px");
		expect(visualRoot(dom)).toBeNull();
		expect(applyVisualRadius(dom)).toBeNull();
		expect(dom.style.getPropertyValue("--postkit-r")).toBe("");
		dom.remove();
	});

	test("a carousel's item marks are left to the item", () => {
		const strip = component("Carousel", "");
		const item = component("Image", FIXTURES[0].html);
		strip.append(item);
		applyVisualRadius(item);
		applyVisualRadius(strip);
		expect(item.querySelector("[data-postkit-visual]")).not.toBeNull();
		strip.remove();
	});
});
