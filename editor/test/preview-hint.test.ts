import { describe, expect, test } from "bun:test";
import "./dom";
import {
	markPreview,
	PREFETCH_COMMAND,
	PREVIEW_HINT,
} from "../src/nodeviews/preview-hint";

const hints = (dom: HTMLElement) =>
	dom.querySelectorAll(`:scope > [${PREVIEW_HINT}]`);

describe("the missing-preview hint under a block", () => {
	test("a draft render adds one hint that names the command", () => {
		const dom = document.createElement("div");
		markPreview(dom, { status: "ok", html: "", preview: "missing" });
		markPreview(dom, { status: "ok", html: "", preview: "missing" });
		expect(hints(dom)).toHaveLength(1);
		const hint = hints(dom)[0] as HTMLElement;
		expect(hint.textContent).toBe(
			`No preview saved yet. Run ${PREFETCH_COMMAND} before publishing.`,
		);
		expect(hint.getAttribute("contenteditable")).toBe("false");
	});

	test("a saved preview, a failure or a blank card removes it", () => {
		for (const outcome of [
			{ status: "ok", html: "" } as const,
			{ status: "error", message: "boom" } as const,
			null,
		]) {
			const dom = document.createElement("div");
			markPreview(dom, { status: "ok", html: "", preview: "missing" });
			markPreview(dom, outcome);
			expect(hints(dom)).toHaveLength(0);
		}
	});
});
