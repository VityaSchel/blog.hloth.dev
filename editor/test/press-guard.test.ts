import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import "./dom";
import {
	BURST_MS,
	BURST_PX,
	guardPresses,
	trackPresses,
} from "../src/ui/inspector/press-guard";

const SPOT = { x: 300, y: 720 };
const FAST_MS = 60;

let heard: string[] = [];
let now = 1000;
let release: (() => void)[] = [];

const element = (parent: Element, tag: string) =>
	parent.appendChild(document.createElement(tag));

const openPanel = () => {
	const root = element(document.body, "section");
	root.setAttribute("data-postkit-inspector", "sheet");
	const control = element(root, "button");
	for (const type of ["pointerdown", "mousedown", "click"])
		control.addEventListener(type, () => heard.push(type));
	release.push(guardPresses(root, () => now));
	return { root, control };
};

const fire = (target: Element, event: Event) => {
	Object.defineProperty(event, "timeStamp", { value: now });
	target.dispatchEvent(event);
	return event;
};

const press = (
	target: Element,
	{ x, y } = SPOT,
	count = 1,
	options = { bubbles: true, cancelable: true, clientX: x, clientY: y },
) => {
	fire(target, new PointerEvent("pointerdown", options));
	const mousedown = new MouseEvent("mousedown", { ...options, detail: count });
	fire(target, mousedown);
	fire(target, new MouseEvent("click", { ...options, detail: count }));
	now += FAST_MS;
	return mousedown.defaultPrevented;
};

const ALL = ["pointerdown", "mousedown", "click"];

beforeEach(() => {
	heard = [];
	now += BURST_MS * 2;
	release = [trackPresses(document)];
});

afterEach(() => {
	for (const stop of release) stop();
	document.body.innerHTML = "";
});

describe("clicks that began before the panel slid under the pointer", () => {
	test("the next fast clicks reach no control and move no focus", () => {
		const picture = element(document.body, "div");
		press(picture);
		press(picture);
		const { control } = openPanel();
		expect(press(control)).toBe(true);
		expect(press(control, { x: SPOT.x + BURST_PX, y: SPOT.y })).toBe(true);
		expect(heard).toEqual([]);
	});

	test("a click at the same spot after a pause reaches the control", () => {
		press(element(document.body, "div"));
		const { control } = openPanel();
		now += BURST_MS + 1;
		expect(press(control)).toBe(false);
		expect(heard).toEqual(ALL);
	});

	test("a panel that took long to appear still takes no press meant for the picture", () => {
		press(element(document.body, "div"));
		now += BURST_MS * 3;
		const { control } = openPanel();
		expect(press(control)).toBe(true);
		expect(heard).toEqual([]);
	});

	test("a third click the system still counts clicks nothing, however late", () => {
		const picture = element(document.body, "div");
		press(picture, SPOT, 1);
		press(picture, SPOT, 2);
		const { control } = openPanel();
		now += BURST_MS * 3;
		expect(press(control, SPOT, 3)).toBe(true);
		expect(heard).toEqual(["pointerdown"]);
	});

	test("a click elsewhere in the panel reaches the control at once", () => {
		press(element(document.body, "div"));
		const { control } = openPanel();
		expect(press(control, { x: SPOT.x, y: SPOT.y + BURST_PX + 1 })).toBe(false);
		expect(heard).toEqual(ALL);
	});

	test("↵ on a control clicks it right after a stray press", () => {
		press(element(document.body, "div"));
		const { control } = openPanel();
		press(control);
		fire(control, new MouseEvent("click", { bubbles: true, detail: 0 }));
		expect(heard).toEqual(["click"]);
	});

	test("fast clicks that began in the panel go on when it is mounted again", () => {
		const first = openPanel();
		press(first.control);
		first.root.remove();
		const second = openPanel();
		press(second.control);
		press(second.control);
		expect(heard).toEqual([...ALL, ...ALL, ...ALL]);
	});
});
