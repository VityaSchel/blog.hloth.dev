import {
	componentSpecs,
	type PropSpec,
} from "blog.hloth.dev-shared/src/component-specs";
import { emojiManifest } from "blog.hloth.dev-shared/src/emoji-manifest.generated";
import type { Shape } from "./parity";
import { COMBOS, TRICKY } from "./parity-combos";

export type ParityStep =
	| { kind: "text"; label: string; value: string }
	| { kind: "switch"; label: string; on: boolean }
	| { kind: "emoji"; label: string; code: string }
	| { kind: "asset"; label: string; file: "image" | "video" };

export type ParityCase = {
	component: string;
	prop: string;
	value: string;
	steps: ParityStep[];
};

export const SENTINEL = "Parity matrix";
export const CLIP = "parity-clip.webm";

const BASE: Record<string, (n: number) => string> = {
	Image: (n) =>
		`<Image src={placeholder1} alt="Parity image ${n}">\n  Parity caption ${n}\n</Image>`,
	Video: (n) => `<Video src={parityClip} alt="Parity video ${n}" />`,
	Callout: (n) => `<Callout icon="smarty">Parity callout ${n}</Callout>`,
	Embed: () => `<Embed url="https://example.org" service="Example" />`,
	RichLink: () => `<RichLink url="https://example.org" />`,
	Emoji: (n) => `Parity emoji ${n} <Emoji icon="smarty" /> inline`,
	Carousel: () =>
		`<Carousel>\n  <Image src={placeholder1} alt="Carousel one" />\n  <Image src={placeholder1} alt="Carousel two" />\n</Carousel>`,
	Panorama: () =>
		`<Panorama>\n  <Image src={placeholder1} alt="Panorama" />\n</Panorama>`,
	Attachments: () =>
		`<Attachments>\n  - [Parity file](https://example.org/file.zip)\n</Attachments>`,
	Gallery: (n) =>
		`<Gallery caption="Parity gallery ${n}">\n  <Image src={placeholder1} alt="Gallery one" />\n  <Image src={placeholder1} alt="Gallery two" />\n</Gallery>`,
	Sketch: (n) =>
		`<Sketch src={placeholder1} alt="Parity sketch ${n}" side="right" rotate={4} />\n\n---`,
};

const stringValues = (name: string) =>
	name === "url"
		? ["", "https://example.com/", "https://example.org/?a=1&b=2"]
		: name === "emoji"
			? ["", "💡", "🏳️‍🌈"]
			: ["", "Parity value", TRICKY];

const valueCases = (prop: PropSpec): [string, ParityStep[]][] => {
	const text = (value: string): [string, ParityStep[]] => [
		value ? JSON.stringify(value) : "empty",
		[{ kind: "text", label: prop.label, value }],
	];
	switch (prop.kind) {
		case "string":
			return stringValues(prop.name).map(text);
		case "number":
			return [
				"",
				String(prop.min),
				String(prop.max),
				String(prop.max * 2.5),
				"1.5",
				"0.1",
				"-3",
				"1.234",
			].map(text);
		case "boolean":
			return [
				["on", [{ kind: "switch", label: prop.label, on: true }]],
				[
					"off",
					[
						{ kind: "switch", label: prop.label, on: true },
						{ kind: "switch", label: prop.label, on: false },
					],
				],
			];
		case "emoji":
			return [emojiManifest[0].code, "gpl", emojiManifest.at(-1)!.code].map(
				(code) => [code, [{ kind: "emoji", label: prop.label, code }]],
			);
		case "asset":
			return [
				["upload", [{ kind: "asset", label: prop.label, file: prop.accept }]],
			];
		case "original":
			return [];
	}
};

export const FAILING = [
	{
		component: "Embed",
		prop: "service",
		value: "empty",
		message: "Service argument must be provided for this URL",
	},
];

const failing = (component: string, prop: string, value: string) =>
	FAILING.some(
		(entry) =>
			entry.component === component &&
			entry.prop === prop &&
			entry.value === value,
	);

export const parityCases = (component: string): ParityCase[] => {
	const spec = componentSpecs.find((entry) => entry.name === component)!;
	return [
		{ component, prop: "—", value: "defaults", steps: [] },
		...spec.props.flatMap((prop: PropSpec) =>
			valueCases(prop)
				.filter(([value]) => !failing(component, prop.name, value))
				.map(([value, steps]) => ({
					component,
					prop: prop.name,
					value,
					steps,
				})),
		),
		...COMBOS.filter((combo) => combo.component === component),
	];
};

const caseLabel = (index: number) => `Case ${index + 1}`;

export const paritySection = (cases: ParityCase[]) =>
	[
		`import parityClip from "./${CLIP}";`,
		SENTINEL,
		...cases.flatMap((entry, index) => [
			caseLabel(index),
			BASE[entry.component](index + 1),
		]),
	].join("\n\n");

export const isLabel = (node: Shape | string) =>
	typeof node !== "string" &&
	node.tag === "p" &&
	node.children.length === 1 &&
	/^Case \d+$/.test(String(node.children[0]).trim());

export const splitCases = (nodes: (Shape | string)[]) =>
	nodes.reduce<(Shape | string)[][]>((groups, node) => {
		if (isLabel(node)) groups.push([]);
		else groups.at(-1)?.push(node);
		return groups;
	}, []);

export const PARITY_COMPONENTS = componentSpecs.map((spec) => spec.name);
