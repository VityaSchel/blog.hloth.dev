import type { LucideIcon } from "@lucide/svelte";
import Globe from "@lucide/svelte/icons/globe";
import Link from "@lucide/svelte/icons/link";
import MonitorPlay from "@lucide/svelte/icons/monitor-play";
import { embedService } from "blog.hloth.dev-shared/src/embed-services";
import type { PasteChoice } from "./paste-url";

export type PasteRow = {
	id: PasteChoice;
	icon: LucideIcon;
	label: string;
	description: string;
	verb: string;
};

const CONTAINERS: Record<string, string> = {
	list: "list",
	blockquote: "quote",
	callout: "callout",
};

export const belowWhat = (topName: string) =>
	`below the ${CONTAINERS[topName] ?? "paragraph"}`;

const host = (url: string) => {
	try {
		return new URL(url).hostname.replace(/^www\./, "");
	} catch {
		return url;
	}
};

export const pasteRows = (
	url: string,
	choices: PasteChoice[],
	below: string | null,
): PasteRow[] =>
	choices.map((id) => {
		if (id === "link")
			return {
				id,
				icon: Link,
				label: "Link",
				description: "Keep it in the text",
				verb: "Keep link",
			};
		if (id === "embed")
			return {
				id,
				icon: MonitorPlay,
				label: "Embed",
				description: `${embedService(url) ?? "Web"} player${below ? ` ${below}` : ""}`,
				verb: "Embed",
			};
		return {
			id,
			icon: Globe,
			label: "Link card",
			description: below
				? `Preview card ${below}`
				: `Preview card for ${host(url)}`,
			verb: "Make card",
		};
	});

export const stepPaste = (
	choices: PasteChoice[],
	active: PasteChoice | null,
	key: "next" | "previous",
): PasteChoice | null => {
	const index = active === null ? -1 : choices.indexOf(active);
	if (key === "next")
		return index + 1 < choices.length ? choices[index + 1]! : null;
	if (index === -1) return choices[choices.length - 1] ?? null;
	return index === 0 ? null : choices[index - 1]!;
};

export const pasteMessage = (rows: PasteRow[], active: PasteChoice | null) => {
	const index = rows.findIndex((row) => row.id === active);
	if (index >= 0)
		return `${rows[index]!.label}, ${index + 1} of ${rows.length}`;
	const others = rows
		.filter((row) => row.id !== "link")
		.map((row) => row.label);
	return `Pasted a link. Press down arrow for ${others.join(" or ")}.`;
};
