import { getContext, setContext, type Snippet } from "svelte";

export type NestedView = {
	title: string;
	instance?: string;
	backLabel: string;
	back: () => void;
	controls?: Snippet;
};

export class InspectorShell {
	nested = $state<NestedView | null>(null);

	nest(view: NestedView) {
		this.nested = view;
		return () => {
			if (this.nested === view) this.nested = null;
		};
	}

	back() {
		const view = this.nested;
		if (!view) return false;
		view.back();
		return true;
	}
}

const KEY = Symbol("postkit-inspector-shell");

export const provideInspectorShell = () =>
	setContext(KEY, new InspectorShell());

export const inspectorShell = () => getContext<InspectorShell | undefined>(KEY);
