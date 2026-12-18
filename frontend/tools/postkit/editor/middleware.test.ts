import { expect, test } from "bun:test";
import { stripDevToolbar } from "$editor/server/dev-toolbar";

const page = `<head><script type="module" src="/node_modules/astro/dist/runtime/client/dev-toolbar/entrypoint.js?v=1"></script><script type="module" src="/@vite/client"></script></head>`;

test("only the dev toolbar script is stripped from editor pages", () => {
	const stripped = stripDevToolbar(page);
	expect(stripped).not.toContain("dev-toolbar");
	expect(stripped).toContain("/@vite/client");
});
