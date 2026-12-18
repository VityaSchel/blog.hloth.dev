import { describe, expect, test } from "bun:test";
import { takeSlot } from "../src/media/slots";

describe("upload transfer slots", () => {
	test("a third transfer waits until one of two finishes, and a canceled wait never starts", () => {
		const started: string[] = [];
		const done: Record<string, () => void> = {};
		const start = (name: string) =>
			takeSlot((finish) => {
				started.push(name);
				done[name] = finish;
			});
		start("a");
		start("b");
		const leaveC = start("c");
		start("d");
		expect(started).toEqual(["a", "b"]);
		leaveC();
		done.a();
		done.a();
		expect(started).toEqual(["a", "b", "d"]);
		done.b();
		done.d();
		start("e");
		expect(started).toEqual(["a", "b", "d", "e"]);
		done.e();
	});
});
