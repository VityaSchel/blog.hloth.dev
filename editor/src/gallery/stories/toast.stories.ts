import type { Action, Story, StoryState } from "../registry";

const TOAST = "[data-sonner-toast]";
const PILL = ".postkit-status";

const SHOWN: Action[] = [
	{ gone: `${TOAST}[data-removed=true]` },
	{ wait: "[data-toast-rows=shown]" },
	{ wait: `${TOAST}[data-mounted=true]` },
];

const rows = (
	list: string[],
	extra: { pill?: string; actions?: Action[] } = {},
): StoryState => ({
	props: { rows: list, pill: extra.pill },
	actions: [...SHOWN, ...(extra.actions ?? [])],
});

export default {
	id: "toast",
	kind: "view",
	group: "panels",
	view: () => import("../../ui/feedback/ToastRowsView.svelte"),
	capture: [TOAST, PILL],
	states: {
		"save-retrying": rows(["save-retrying"], { pill: "Retrying" }),
		"save-offline": rows(["save-offline"], { pill: "Server offline" }),
		"header-save-failed": rows(["header-save-failed"]),
		"upload-added": rows(["upload-added"]),
		"uploads-added": rows(["uploads-added"]),
		"upload-failed": rows(["upload-failed"]),
		"upload-failed-retry": rows(["upload-failed-retry"]),
		"upload-failed-long-name": rows(["upload-failed-long-name"]),
		"uploads-progress": rows(["uploads-progress"]),
		"stacked-collapsed": rows(
			["upload-added", "save-offline", "upload-failed"],
			{ pill: "Server offline" },
		),
		"stacked-expanded": rows(
			["upload-added", "save-offline", "upload-failed"],
			{
				pill: "Server offline",
				actions: [{ hover: `${TOAST}[data-front=true]` }],
			},
		),
		"focus-action": {
			...rows(["upload-failed-retry"]),
			actions: [
				...SHOWN,
				{ focus: "[data-toast-action=retry]" },
				{ press: "Tab" },
			],
			ariaOnly: true,
		},
		"details-open": {
			...rows(["upload-failed"]),
			actions: [
				...SHOWN,
				{ click: "[data-toast-action=details]" },
				{ wait: "[data-postkit-error-details]" },
			],
		},
	},
} satisfies Story;
