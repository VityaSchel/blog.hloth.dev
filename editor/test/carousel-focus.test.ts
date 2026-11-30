import { describe, expect, test } from "bun:test";
import {
	requestFocus,
	takeFieldIn,
	takeFocus,
} from "../src/ui/content/carousel-focus";

const ALT = "postkit-field-alt";
const SWITCH = "postkit-field-display-as";

describe("focus asked for across a settings swap", () => {
	test("the album switch takes the segment it asked for", () => {
		requestFocus({ kind: "field", id: `${SWITCH}-carousel` }, 1000);
		expect(takeFieldIn(SWITCH, 1200)).toBe(`${SWITCH}-carousel`);
	});

	test("the album switch leaves another field's request alone", () => {
		requestFocus({ kind: "field", id: ALT }, 1000);
		expect(takeFieldIn(SWITCH, 1200)).toBeNull();
		expect(takeFocus("field", 1200)?.id).toBe(ALT);
	});

	test("the album switch leaves a row's request alone", () => {
		requestFocus({ kind: "row", index: 2 }, 1000);
		expect(takeFieldIn(SWITCH, 1200)).toBeNull();
		expect(takeFocus("row", 1200)?.index).toBe(2);
	});

	test("a request older than the swap is dropped", () => {
		requestFocus({ kind: "field", id: `${SWITCH}-gallery` }, 1000);
		expect(takeFieldIn(SWITCH, 1601)).toBeNull();
	});
});
