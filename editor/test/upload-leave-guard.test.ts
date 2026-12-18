import { describe, expect, test } from "bun:test";
import { installUploadLeaveGuard } from "../src/feedback/upload-leave-guard";

const leave = (target: EventTarget) => {
	const event = new Event("beforeunload", { cancelable: true });
	target.dispatchEvent(event);
	return event.defaultPrevented;
};

describe("leaving the page while uploads work", () => {
	test.each([
		[true, true],
		[false, false],
	])("working %p asks before leaving: %p", (working, asks) => {
		const target = new EventTarget();
		installUploadLeaveGuard(() => working, target);
		expect(leave(target)).toBe(asks);
	});

	test("reads the uploads at the moment the page unloads", () => {
		const target = new EventTarget();
		let working = false;
		installUploadLeaveGuard(() => working, target);
		expect(leave(target)).toBe(false);
		working = true;
		expect(leave(target)).toBe(true);
		working = false;
		expect(leave(target)).toBe(false);
	});

	test("asks nothing once the editor is gone", () => {
		const target = new EventTarget();
		const remove = installUploadLeaveGuard(() => true, target);
		remove();
		expect(leave(target)).toBe(false);
	});
});
