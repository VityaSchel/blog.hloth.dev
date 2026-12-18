import { describe, expect, test } from "bun:test";
import "./dom";
import type { Component } from "svelte";
import type { ViewMutationRecord } from "prosemirror-view";
import { mountView, type Mounter } from "../src/nodeviews/mount-view";

const fake = () => {
	const calls = {
		mounted: 0,
		unmounted: 0,
		props: {} as Record<string, unknown>,
	};
	const mounter: Mounter = {
		mount: (_component, { target, props }) => {
			calls.mounted += 1;
			calls.props = props;
			target.innerHTML =
				'<p class="copy">Embed</p><input type="url"><textarea></textarea><button><span class="label">Embed</span></button>';
			return { ping: () => "pong" };
		},
		unmount: () => void (calls.unmounted += 1),
	};
	return { calls, mounter };
};

const mounted = () => {
	const { calls, mounter } = fake();
	const view = mountView<{ ping: () => string }>(
		(() => {}) as unknown as Component<never>,
		{ title: "Embed" },
		{ className: "card", mounter },
	);
	document.body.append(view.host);
	return { view, calls };
};

const event = (type: string, target: Element) => {
	const created = new Event(type, { bubbles: true });
	Object.defineProperty(created, "target", { value: target });
	return created;
};

const EVENTS = [
	"keydown",
	"keypress",
	"beforeinput",
	"input",
	"mousedown",
	"pointerdown",
	"click",
	"paste",
	"copy",
	"cut",
	"compositionstart",
	"compositionend",
	"dragstart",
	"drop",
];

describe("mountView", () => {
	test("mounts into a non-editable host with props and exports", () => {
		const { view, calls } = mounted();
		expect(view.host.contentEditable).toBe("false");
		expect(view.host.className).toBe("card");
		expect(view.host.hasAttribute("data-postkit-view")).toBe(true);
		expect(calls.props).toEqual({ title: "Embed" });
		expect(view.exports.ping()).toBe("pong");
		view.destroy();
	});

	test("stopEvent keeps every event inside an input, textarea or button", () => {
		const { view } = mounted();
		for (const selector of ["input", "textarea", "button", ".label"]) {
			const target = view.host.querySelector(selector)!;
			for (const type of EVENTS)
				expect(view.stopEvent(event(type, target)), `${type} ${selector}`).toBe(
					true,
				);
		}
		view.destroy();
	});

	test("stopEvent lets the card body and the document through", () => {
		const { view } = mounted();
		const outside = document.createElement("p");
		document.body.append(outside);
		for (const type of EVENTS) {
			expect(
				view.stopEvent(event(type, view.host.querySelector(".copy")!)),
			).toBe(false);
			expect(view.stopEvent(event(type, view.host))).toBe(false);
			expect(view.stopEvent(event(type, outside))).toBe(false);
		}
		outside.remove();
		view.destroy();
	});

	test("ignoreMutation covers the host and nothing else", () => {
		const { view } = mounted();
		const copy = view.host.querySelector(".copy")!;
		const record = (type: string, target: Node) =>
			({ type, target }) as unknown as ViewMutationRecord;
		for (const type of [
			"childList",
			"characterData",
			"attributes",
			"selection",
		]) {
			expect(view.ignoreMutation(record(type, copy))).toBe(true);
			expect(view.ignoreMutation(record(type, view.host))).toBe(true);
			expect(view.ignoreMutation(record(type, document.body))).toBe(false);
		}
		view.destroy();
	});

	test("destroy unmounts once and removes the host", () => {
		const { view, calls } = mounted();
		view.destroy();
		view.destroy();
		expect(calls.unmounted).toBe(1);
		expect(view.host.isConnected).toBe(false);
		expect(view.stopEvent(event("keydown", view.host))).toBe(false);
	});
});
