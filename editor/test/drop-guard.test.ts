import { afterEach, expect, test } from "bun:test";
import "./dom";

const { installDropGuard } = await import("../src/plugins/drop-guard");

const cleanups: (() => void)[] = [];
afterEach(() => {
	for (const cleanup of cleanups.splice(0)) cleanup();
	document.body.replaceChildren();
});

const dragOver = (target: Element, accept: boolean) => {
	const transfer = { dropEffect: "copy" };
	const event = new Event("dragover", { bubbles: true, cancelable: true });
	Object.defineProperty(event, "dataTransfer", { value: transfer });
	if (accept) target.addEventListener("dragover", (e) => e.preventDefault());
	target.dispatchEvent(event);
	return { prevented: event.defaultPrevented, effect: transfer.dropEffect };
};

const mount = () => {
	const root = document.createElement("div");
	const panel = document.createElement("div");
	const inspector = document.createElement("div");
	inspector.dataset.postkitInspector = "sheet";
	inspector.append(document.createElement("button"));
	document.body.append(root, panel, inspector);
	cleanups.push(installDropGuard(root));
	return { root, panel, inspector };
};

test("a drag outside the editor root is refused", () => {
	const { panel } = mount();
	expect(dragOver(panel, false)).toEqual({ prevented: true, effect: "none" });
});

test("another editable outside the root is refused even when it accepts the drag", () => {
	const { panel } = mount();
	expect(dragOver(panel, true)).toEqual({ prevented: true, effect: "none" });
});

test("a drop target inside the inspector keeps its effect", () => {
	const { inspector } = mount();
	expect(dragOver(inspector.firstElementChild!, true)).toEqual({
		prevented: true,
		effect: "copy",
	});
});

test("a drag inside the root is left to the editor", () => {
	const { root } = mount();
	expect(dragOver(root, false)).toEqual({ prevented: false, effect: "copy" });
});
