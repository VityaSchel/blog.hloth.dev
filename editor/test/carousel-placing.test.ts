import { describe, expect, test } from "bun:test";
import { serializeLineage } from "../src/mdx-doc/serialize";
import { carouselAt } from "../src/media/carousel";
import { assetAttributes, placeUpload } from "../src/media/place";
import {
	FRONT,
	THREE,
	body,
	carouselPos,
	load,
	result,
} from "./carousel-fixture";

describe("placing finished uploads", () => {
	test("an upload fills the carousel's blank slot first", () => {
		const { state, baseline } = load(
			'<Carousel>\n\t<Image alt="" />\n</Carousel>\n',
		);
		const carousel = carouselAt(state.doc, carouselPos(state))!;
		const end = carousel.pos + carousel.node.nodeSize - 1;
		const filled = state.apply(placeUpload(state, end, result));
		expect(carouselAt(filled.doc, carouselPos(filled))!.node.childCount).toBe(
			1,
		);
		const second = filled.apply(
			placeUpload(
				filled,
				carouselAt(filled.doc, carouselPos(filled))!.pos +
					carouselAt(filled.doc, carouselPos(filled))!.node.nodeSize -
					1,
				{ files: ["def.avif"], identifiers: ["imgdef"] },
			),
		);
		expect(body(second, baseline)).toBe(
			'<Carousel>\n\t<Image src={imgabc} alt="" />\n\t<Image src={imgdef} alt="" />\n</Carousel>\n',
		);
	});

	test("uploads appended to a hand-written carousel keep its tight form and group imports", () => {
		const { state, baseline } = load(THREE);
		let next = state;
		for (const stem of ["abc", "def"]) {
			const carousel = carouselAt(next.doc, carouselPos(next))!;
			next = next.apply(
				placeUpload(next, carousel.pos + carousel.node.nodeSize - 1, {
					files: [`${stem}.avif`],
					identifiers: [`img${stem}`],
				}),
			);
		}
		const declarations = {
			imports: new Map([
				...baseline.declarations.imports,
				["imgabc", 'import imgabc from "./abc.avif";'],
				["imgdef", 'import imgdef from "./def.avif";'],
			]),
			definitions: baseline.declarations.definitions,
		};
		const source = serializeLineage(
			{
				doc: next.doc,
				frontmatter: baseline.frontmatter?.raw ?? null,
				declarations,
			},
			baseline,
		).source;
		const items =
			'\t<Image src={imgabc} alt="" />\n\t<Image src={imgdef} alt="" />\n';
		expect(source).toBe(
			`${FRONT.slice(0, -1)}import imgabc from "./abc.avif";\nimport imgdef from "./def.avif";\n\n${THREE.replace("</Carousel>", `${items}</Carousel>`)}`,
		);
	});

	test("outside a carousel an upload lands at the nearest block boundary", () => {
		const { state } = load("First paragraph.\n\nSecond paragraph.\n");
		let inside = -1;
		state.doc.descendants((node, pos) => {
			if (node.textContent === "First paragraph." && node.isTextblock)
				inside = pos + node.nodeSize - 3;
		});
		const placed = state.apply(placeUpload(state, inside, result));
		const names: string[] = [];
		placed.doc.forEach((node) =>
			names.push(node.textContent || node.type.name),
		);
		const first = names.indexOf("First paragraph.");
		expect(names.slice(first, first + 3)).toEqual([
			"First paragraph.",
			"image",
			"Second paragraph.",
		]);
	});

	test("videos get the Safari companion source", () => {
		expect(
			assetAttributes({
				files: ["a.webm", "a-hvc1.mp4", "a-poster.avif"],
				identifiers: ["videoa", "videoaHvc1"],
			}),
		).toEqual([
			{ kind: "expression", name: "src", value: "videoa" },
			{ kind: "expression", name: "srcHvc1", value: "videoaHvc1" },
			{ kind: "string", name: "alt", value: "" },
		]);
	});
});
