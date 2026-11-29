import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import {
	BANNER_SHAPE,
	BANNER_VIEW_BOX,
} from "blog.hloth.dev-editor/src/header/banner-shape";

const css = readFileSync(
	new URL("../../../src/styles/global.css", import.meta.url),
	"utf8",
);
const masks = [
	...css.matchAll(/\.banner-clip\s*\{\s*mask-image:\s*url\('([^']+)'\)/g),
].map((match) => match[1]);

test("the site defines a narrow and a wide banner mask", () => {
	expect(masks).toHaveLength(2);
});

test("the banner outline uses the site's mask shapes", () => {
	const [narrow, wide] = masks;
	expect(narrow).toContain(`viewBox="${BANNER_VIEW_BOX}"`);
	expect(narrow).toContain(`d="${BANNER_SHAPE.narrow}"`);
	expect(wide).toContain(`viewBox="${BANNER_VIEW_BOX}"`);
	expect(wide).toContain(`d="${BANNER_SHAPE.wide}"`);
});

test("the wide mask switches at the breakpoint the outline uses", () => {
	expect(css).toMatch(/@media \(width >= 48rem\) \{\s*\.banner-clip/);
});
