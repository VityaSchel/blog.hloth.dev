import { describe, expect, test } from "bun:test";
import { sanitizeFragment } from "$editor/server/sanitize";

const fragment = `<figure data-astro-source-file="/x/Image.astro" data-astro-source-loc="40:2">
<script type="module" src="/x?astro&type=script"></script>
<style>figcaption{color:red}</style>
<a href="/big.avif" target="_blank" class="img-container"><img class="ph backdrop-blur-2xl" src="/i.avif"></a>
<astro-island uid="abc" component-url="/Paywall.svelte" component-export="default" renderer-url="/svelte.js" client="visible" opts="{}" props="{}" ssr await-children before-hydration-url="/hydration.js" server-render-time="1.2"><!--[--><ol><astro-slot><span data-pm-slot="true"></span></astro-slot></ol><!--]--><template data-astro-template>fallback</template><!--astro:end--></astro-island>
</figure>`;

describe("rendered fragments are made static", () => {
	const output = sanitizeFragment(fragment);

	test("scripts, styles and hydration templates are gone", () => {
		expect(output).not.toContain("<script");
		expect(output).not.toContain("<style");
		expect(output).not.toContain("data-astro-template");
	});

	test("islands become inert containers that keep their server-rendered children", () => {
		expect(output).not.toContain("<astro-island");
		expect(output).not.toContain("<astro-slot");
		expect(output).not.toContain("<!--");
		expect(output).toContain(
			'<div data-island=""><ol><span data-pm-slot="true"></span></ol></div>',
		);
	});

	test("dev-only source attributes are stripped and the fragment is trimmed", () => {
		expect(output).not.toContain("data-astro-source");
		expect(output.startsWith("<figure>")).toBe(true);
		expect(output.endsWith("</figure>")).toBe(true);
	});

	test("chrome links cannot navigate and images cannot be dragged", () => {
		expect(output).toContain('data-href="/big.avif"');
		expect(output).not.toMatch(/\shref=/);
		expect(output).not.toContain("target=");
		expect(output).toContain('draggable="false"');
	});

	test("whitespace between blocks disappears, spaces between inline text stay", () => {
		expect(output).not.toMatch(/>\s+</);
		expect(sanitizeFragment("<pre>  keep\n  this </pre>")).toBe(
			"<pre>  keep\n  this </pre>",
		);
		expect(sanitizeFragment("<p>Please <a>donate</a> <em>now</em></p>")).toBe(
			"<p>Please <a>donate</a> <em>now</em></p>",
		);
		expect(
			sanitizeFragment(
				'<a class="img-container"> <picture> <img> </picture> </a>',
			),
		).toBe(
			'<a class="img-container"><picture><img draggable="false"></picture></a>',
		);
	});

	test("a blurred image's reveal control cannot toggle or take focus", () => {
		expect(
			sanitizeFragment(
				'<div class="image-blur"><details class="image-blur-toggle"><summary>Show image</summary></details><a href="/big.avif" class="img-container"><img></a></div>',
			),
		).toBe(
			'<div class="image-blur"><details class="image-blur-toggle" inert=""><summary>Show image</summary></details><a class="img-container" data-href="/big.avif"><img draggable="false"></a></div>',
		);
	});

	test("placeholder blur classes are removed", () => {
		expect(output).not.toMatch(/class="[^"]*\bph\b/);
		expect(output).toContain("backdrop-blur-2xl");
	});

	test("heading anchor links are stripped, leaving a marker for their width, while heading ids stay", () => {
		expect(
			sanitizeFragment(
				'<h2 id="intro" class="group/heading">Intro<a class="ml-2" aria-label="Link to heading" href="#intro">#</a></h2><p><a aria-label="Link to heading" href="#x">keep</a></p>',
			),
		).toBe(
			'<h2 id="intro" class="group/heading" data-postkit-anchor="">Intro</h2><p><a aria-label="Link to heading" data-href="#x">keep</a></p>',
		);
	});
});
