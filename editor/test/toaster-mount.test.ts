import { expect, test } from "bun:test";
import { Glob } from "bun";
import { readFile } from "node:fs/promises";
import path from "node:path";

const source = path.join(import.meta.dir, "../src");
const OWN_PARTS = "lib/components/ui/";

const usages = async (tag: RegExp) => {
	const found: string[] = [];
	for await (const file of new Glob("**/*.svelte").scan(source)) {
		if (file.startsWith(OWN_PARTS)) continue;
		const text = await readFile(path.join(source, file), "utf8");
		const count = text.match(tag)?.length ?? 0;
		for (let index = 0; index < count; index += 1) found.push(file);
	}
	return found.sort();
};

test("one Toaster in the source, mounted by Editor.svelte and the gallery view only", async () => {
	expect(await usages(/<Toaster\b/g)).toEqual([
		"ui/feedback/EditorToaster.svelte",
	]);
	expect(await usages(/<EditorToaster\b/g)).toEqual([
		"Editor.svelte",
		"ui/feedback/ToastRowsView.svelte",
	]);
});

test("the site and the editor share one svelte-sonner that filters by toasterId", async () => {
	const resolveFrom = (directory: string) =>
		Bun.resolveSync("svelte-sonner/package.json", directory);
	const site = resolveFrom(path.join(import.meta.dir, "../../frontend"));
	expect(site).toBe(resolveFrom(path.join(import.meta.dir, "..")));
	const toaster = await readFile(
		path.join(path.dirname(site), "dist/Toaster.svelte"),
		"utf8",
	);
	expect(toaster).toContain("toast.toasterId === id");
	expect(toaster).toContain("!toast.toasterId");
});
