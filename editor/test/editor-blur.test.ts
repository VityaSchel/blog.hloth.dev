import { describe, expect, test } from "bun:test";
import { flush, mountFixture, one, useMount } from "./primitives-mount";

useMount();

describe("the editor's focus state", () => {
	test("a blur fired while Svelte runs a derived still lands, with no error", async () => {
		const host = document.createElement("div");
		document.body.append(host);
		const errors: unknown[] = [];
		const report = (event: ErrorEvent) =>
			errors.push(String(event.error ?? event.message));
		window.addEventListener("error", report);
		await mountFixture("editor-blur", { host });
		expect(one("p").textContent).toBe("true");
		one("button").click();
		await flush();
		window.removeEventListener("error", report);
		expect(one("p").dataset.removing).toBe("true");
		expect(errors).toEqual([]);
		expect(one("p").textContent).toBe("false");
	});
});
