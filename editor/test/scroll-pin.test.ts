import { afterEach, expect, test } from "bun:test";
import "./dom";

const { pinScrollStart } = await import("../src/nodeviews/slot");

const pins: { disconnect: () => void }[] = [];
afterEach(() => {
	for (const pin of pins.splice(0)) pin.disconnect();
	document.body.replaceChildren();
});

const strip = () => {
	const slot = document.body.appendChild(document.createElement("div"));
	for (let index = 0; index < 3; index += 1)
		slot.appendChild(document.createElement("figure"));
	pins.push(pinScrollStart(slot));
	return slot;
};

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

test("a selected item frees the strip; deselecting brings it back to the start", async () => {
	const slot = strip();
	slot.children[2].classList.add("is-selected");
	await settle();
	slot.scrollLeft = 300;
	slot.dispatchEvent(new Event("scroll"));
	expect(slot.scrollLeft).toBe(300);
	slot.children[2].classList.remove("is-selected");
	await settle();
	expect(slot.scrollLeft).toBe(0);
});

test("a strip the author scrolled stays where they left it", async () => {
	const slot = strip();
	slot.dispatchEvent(new Event("wheel"));
	slot.scrollLeft = 300;
	slot.children[1].classList.add("is-selected");
	await settle();
	slot.children[1].classList.remove("is-selected");
	await settle();
	expect(slot.scrollLeft).toBe(300);
});
