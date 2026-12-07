import { describe, expect, test } from "bun:test";
import "./dom";
import type { RenderOutcome } from "../src/api";
import { urlBlock } from "../src/chrome/paste-url";
import { PreviewMark, previewStatus } from "../src/nodeviews/preview-hint";
import type { Mounter } from "../src/nodeviews/mount-view";
import { PreviewStore } from "../src/previews/store";
import type { PreviewResult } from "../src/api";

const VIDEO = "https://www.youtube.com/watch?v=abcdefghijk";
const MISSING: RenderOutcome = { status: "ok", html: "", preview: "missing" };
const SAVED: RenderOutcome = { status: "ok", html: "" };

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const fakeMounter = () => {
	const shown: unknown[] = [];
	const mounter: Mounter = {
		mount: (_, { target, props }) => {
			target.append(document.createElement("button"));
			shown.push(props.status);
			return { show: (status: unknown) => shown.push(status), props };
		},
		unmount: () => undefined,
	};
	return { mounter, shown };
};

const setup = (answer: PreviewResult = { status: "fetched" }) => {
	let resolve: (result: PreviewResult) => void = () => undefined;
	const store = new PreviewStore(
		() => new Promise((done) => (resolve = done)),
		5,
	);
	const dom = document.createElement("div");
	let rerenders = 0;
	const { mounter, shown } = fakeMounter();
	const mark = new PreviewMark(dom, store, () => (rerenders += 1), mounter);
	return {
		store,
		dom,
		mark,
		shown,
		rerenders: () => rerenders,
		land: async () => {
			resolve(answer);
			await pause(0);
		},
	};
};

const statusHost = (dom: HTMLElement) =>
	dom.querySelector(":scope > .postkit-preview-status");

describe("previewStatus", () => {
	test("fetching and failure win over the render; starting shows nothing", () => {
		expect(previewStatus(MISSING, undefined)).toEqual({ state: "missing" });
		expect(previewStatus(SAVED, undefined)).toBeNull();
		expect(previewStatus(MISSING, { status: "starting" })).toBeNull();
		expect(previewStatus(SAVED, { status: "fetching" })).toEqual({
			state: "fetching",
		});
		expect(
			previewStatus(undefined, { status: "failed", message: "Down." }),
		).toEqual({ state: "failed", message: "Down." });
	});
});

describe("PreviewMark", () => {
	test("a missing preview adds one status line at the end of the block", () => {
		const { dom, mark } = setup();
		mark.track(urlBlock("embed", VIDEO));
		mark.mark(MISSING);
		mark.mark(MISSING);
		expect(
			dom.querySelectorAll(":scope > .postkit-preview-status"),
		).toHaveLength(1);
		expect(statusHost(dom)?.getAttribute("contenteditable")).toBe("false");
	});

	test("a preview that lands while the block is pending or missing re-renders it", async () => {
		const { store, mark, rerenders, land } = setup();
		mark.track(urlBlock("embed", VIDEO));
		store.request({ name: "Embed", url: VIDEO });
		await land();
		expect(rerenders()).toBe(1);
		mark.mark(SAVED);
		store.request({ name: "Embed", url: VIDEO });
		await land();
		expect(rerenders()).toBe(1);
	});

	test("a failure shows its cause, and the button retries at once", async () => {
		const { store, dom, mark, shown, land } = setup({
			status: "failed",
			message: "The site answered 503.",
		});
		mark.track(urlBlock("embed", VIDEO));
		mark.mark(MISSING);
		store.request({ name: "Embed", url: VIDEO });
		await land();
		expect(shown.at(-1)).toEqual({
			state: "failed",
			message: "The site answered 503.",
		});
		const button = statusHost(dom)!.querySelector("button")!;
		const event = new MouseEvent("mousedown", { bubbles: true });
		Object.defineProperty(event, "target", { value: button });
		expect(mark.stopEvent(event)).toBe(true);
		const { props } = (
			mark as unknown as {
				mounted: { exports: { props: { onretry: () => void } } };
			}
		).mounted.exports;
		props.onretry();
		expect(store.stateOf({ name: "Embed", url: VIDEO })).toEqual({
			status: "fetching",
		});
		expect(shown.at(-1)).toEqual({ state: "fetching" });
	});

	test("a blank card or a saved preview removes the line", () => {
		const { dom, mark } = setup();
		mark.track(urlBlock("embed", VIDEO));
		mark.mark(MISSING);
		mark.clear();
		expect(statusHost(dom)).toBeNull();
		mark.track(urlBlock("embed", VIDEO));
		mark.mark(SAVED);
		expect(statusHost(dom)).toBeNull();
		mark.destroy();
	});
});
