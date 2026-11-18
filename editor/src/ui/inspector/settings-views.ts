import type { Component } from "svelte";
import type { EditorView } from "prosemirror-view";
import type { ComponentAnchor } from "../../chrome/anchors";

export type SettingsViewProps = {
	view: EditorView;
	version: number;
	target: ComponentAnchor;
	slug: string;
	onclose: () => void;
};

type ViewModule = { default: Component<SettingsViewProps> };

const underVite = () => typeof import.meta.env?.DEV === "boolean";

const modules = (): Record<string, ViewModule> =>
	underVite()
		? import.meta.glob<ViewModule>("./*Settings.svelte", { eager: true })
		: {};

export const settingsViewFor = (name: string) =>
	modules()[`./${name}Settings.svelte`]?.default ?? null;
