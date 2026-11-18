import type { ComponentSpec } from "./component-specs";

export const albumSpecs: ComponentSpec[] = [
	{
		name: "Gallery",
		label: "Gallery",
		container: true,
		inline: false,
		content: "(image | video)+",
		rootTag: "figure",
		slotTag: null,
		props: [{ kind: "string", name: "caption", label: "Caption" }],
	},
	{
		name: "Sketch",
		label: "Sketch",
		container: false,
		inline: false,
		content: null,
		rootTag: "div",
		slotTag: null,
		props: [
			{ kind: "asset", name: "src", label: "Source", accept: "image" },
			{
				kind: "string",
				name: "alt",
				label: "Alt text",
				required: true,
				allowEmpty: true,
			},
			{ kind: "string", name: "side", label: "Side" },
			{
				kind: "number",
				name: "rotate",
				label: "Rotation",
				min: -45,
				max: 45,
				step: 1,
				fallback: 4,
			},
		],
	},
];
