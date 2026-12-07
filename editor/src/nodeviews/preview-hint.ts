import type { Component } from "svelte";
import type { Node as PmNode } from "prosemirror-model";
import type { RenderOutcome } from "../api";
import PreviewStatus, {
	type PreviewStatusView,
} from "../ui/content/PreviewStatus.svelte";
import { MountedView, type Mounter } from "./mount-view";
import { nodeTarget, targetKey, type PreviewTarget } from "../previews/targets";
import type { PreviewState, PreviewStore } from "../previews/store";

export const PREVIEW_HINT = "data-postkit-preview-hint";

type Exports = { show: (status: PreviewStatusView) => void };

export const previewMissing = (outcome: RenderOutcome | null | undefined) =>
	outcome?.status === "ok" && outcome.preview === "missing";

export const previewStatus = (
	outcome: RenderOutcome | null | undefined,
	state: PreviewState | undefined,
): PreviewStatusView | null => {
	if (state?.status === "fetching") return { state: "fetching" };
	if (state?.status === "failed")
		return { state: "failed", message: state.message };
	if (state?.status === "starting") return null;
	return previewMissing(outcome) ? { state: "missing" } : null;
};

export class PreviewMark {
	private target: PreviewTarget | null = null;
	private outcome: RenderOutcome | null | undefined = null;
	private mounted: MountedView<Exports> | null = null;
	private unwatch: () => void;

	constructor(
		private dom: HTMLElement,
		private store: PreviewStore | undefined,
		private rerender: () => void,
		private mounter?: Mounter,
	) {
		this.unwatch = store?.watch(this.changed) ?? (() => undefined);
	}

	track(node: PmNode) {
		this.target = nodeTarget(node);
		this.outcome = undefined;
		this.draw();
	}

	mark(outcome: RenderOutcome) {
		this.outcome = outcome;
		this.draw();
	}

	clear() {
		this.target = null;
		this.outcome = null;
		this.draw();
	}

	private changed = (key: string, landed: boolean) => {
		if (!this.target || key !== targetKey(this.target)) return;
		const stale = this.outcome === undefined || previewMissing(this.outcome);
		if (landed && stale) this.rerender();
		else this.draw();
	};

	private retry = () => {
		if (this.target) this.store?.request(this.target, false);
	};

	private draw() {
		const status = this.target
			? previewStatus(this.outcome, this.store?.stateOf(this.target))
			: null;
		if (!status) return this.unmount();
		this.mounted ??= new MountedView<Exports>(
			PreviewStatus as unknown as Component<never>,
			{ status, onretry: this.retry },
			{ className: "postkit-preview-status", mounter: this.mounter },
		);
		this.mounted.exports.show(status);
		if (this.dom.lastElementChild !== this.mounted.host)
			this.dom.append(this.mounted.host);
	}

	private unmount() {
		this.mounted?.destroy();
		this.mounted = null;
	}

	stopEvent(event: Event) {
		return this.mounted?.stopEvent(event) ?? false;
	}

	destroy() {
		this.unwatch();
		this.unmount();
	}
}
