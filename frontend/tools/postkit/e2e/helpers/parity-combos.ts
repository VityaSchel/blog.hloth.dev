import type { ParityCase } from "./parity-matrix";

export const TRICKY = `Tricky "quotes" & <tags> {braces} ü`;

const serviceless = (value: string, url: string): ParityCase => ({
	component: "Embed",
	prop: "url+service",
	value,
	steps: [
		{ kind: "text", label: "URL", value: url },
		{ kind: "text", label: "Service", value: "" },
	],
});

const altCaption = (value: string, alt: string): ParityCase => ({
	component: "Image",
	prop: "alt+forceAlt",
	value,
	steps: [
		{ kind: "text", label: "Alt text", value: alt },
		{ kind: "switch", label: "Show alt as caption", on: true },
	],
});

export const COMBOS: ParityCase[] = [
	{
		component: "Image",
		prop: "forceAlt+background",
		value: "background off after forceAlt",
		steps: [
			{ kind: "switch", label: "Show alt as caption", on: true },
			{ kind: "switch", label: "Padded background", on: false },
		],
	},
	{
		component: "Video",
		prop: "autoplay+controls",
		value: "controls on with autoplay",
		steps: [
			{ kind: "switch", label: "Autoplay", on: true },
			{ kind: "switch", label: "Controls", on: true },
		],
	},
	{
		component: "Callout",
		prop: "icon+emoji",
		value: "icon replaces unicode emoji",
		steps: [
			{ kind: "text", label: "Unicode emoji", value: "💡" },
			{ kind: "emoji", label: "Emoji", code: "gpl" },
		],
	},
	serviceless(
		"Spotify, no service",
		"https://open.spotify.com/embed/track/4uLU6hMCjMI75M1A2tKUQC",
	),
	serviceless("x.com, no service", "https://x.com/hloth/status/1"),
	{
		component: "Callout",
		prop: "icon+emoji",
		value: "neither",
		steps: [
			{ kind: "text", label: "Unicode emoji", value: "💡" },
			{ kind: "text", label: "Unicode emoji", value: "" },
		],
	},
	altCaption("empty alt as caption", ""),
	altCaption("tricky alt as caption", TRICKY),
	{
		component: "Video",
		prop: "autoplay+controls",
		value: "controls on, autoplay off",
		steps: [
			{ kind: "switch", label: "Controls", on: false },
			{ kind: "switch", label: "Controls", on: true },
		],
	},
];
