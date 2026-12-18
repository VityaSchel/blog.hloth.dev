import { mount, unmount, type Component } from "svelte";
import type { ViewMutationRecord } from "prosemirror-view";

const CONTROLS = "input, textarea, button, select";

export type Mounter = {
	mount: (
		component: Component<never>,
		options: { target: HTMLElement; props: Record<string, unknown> },
	) => Record<string, unknown>;
	unmount: (instance: Record<string, unknown>) => unknown;
};

const svelte: Mounter = {
	mount: (component, options) =>
		mount(component as Component<Record<string, unknown>>, options),
	unmount: (instance) => unmount(instance),
};

export type MountOptions = { className?: string; mounter?: Mounter };

export class MountedView<Exports = Record<string, unknown>> {
	readonly host: HTMLElement;
	readonly exports: Exports;
	private mounter: Mounter;
	private instance: Record<string, unknown> | null;

	constructor(
		component: Component<never>,
		props: Record<string, unknown>,
		{ className, mounter = svelte }: MountOptions = {},
	) {
		this.mounter = mounter;
		this.host = document.createElement("div");
		this.host.contentEditable = "false";
		this.host.dataset.postkitView = "";
		if (className) this.host.className = className;
		this.instance = mounter.mount(component, { target: this.host, props });
		this.exports = this.instance as Exports;
	}

	owns(target: EventTarget | null) {
		return target instanceof Node && this.host.contains(target);
	}

	inControl(target: EventTarget | null) {
		if (!this.owns(target)) return false;
		const element =
			target instanceof Element ? target : (target as Node).parentElement;
		const control = element?.closest(CONTROLS);
		return Boolean(control && this.host.contains(control));
	}

	stopEvent(event: Event) {
		return this.inControl(event.target);
	}

	ignoreMutation(mutation: ViewMutationRecord) {
		return this.owns(mutation.target);
	}

	destroy() {
		if (!this.instance) return;
		this.mounter.unmount(this.instance);
		this.instance = null;
		this.host.remove();
	}
}

export const mountView = <Exports = Record<string, unknown>>(
	component: Component<never>,
	props: Record<string, unknown>,
	options?: MountOptions,
) => new MountedView<Exports>(component, props, options);
