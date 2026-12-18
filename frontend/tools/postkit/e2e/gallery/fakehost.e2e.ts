import { expect, test } from "@playwright/test";
import { openStory } from "../helpers/gallery-page";

test("FakeHost passes render and highlight to the server @harness", async ({
	page,
}) => {
	await openStory(page, "handle", "rest", "light");
	const outcome = await page.evaluate(async () => {
		const post = async (url: string, body: object) => {
			try {
				const response = await fetch(url, {
					method: "POST",
					headers: { "content-type": "application/json" },
					body: JSON.stringify(body),
				});
				return { status: response.status, body: await response.json() };
			} catch (error) {
				return { status: 0, body: String(error) };
			}
		};
		return {
			render: await post("/_editor/render", {
				slug: "drafts/gallery-small",
				items: [
					{
						key: "c",
						name: "Callout",
						attributes: [{ kind: "string", name: "emoji", value: "💡" }],
						children: "Hello",
					},
				],
			}),
			highlight: await post("/_editor/highlight", {
				blocks: [{ key: "h", code: "const a = 1;", lang: "ts" }],
			}),
		};
	});
	expect(outcome.render.status, JSON.stringify(outcome.render)).toBe(200);
	expect(
		outcome.render.body.results.c,
		JSON.stringify(outcome.render),
	).toMatchObject({
		status: "ok",
		html: expect.stringContaining("Hello"),
	});
	expect(outcome.highlight.status, JSON.stringify(outcome.highlight)).toBe(200);
	expect(outcome.highlight.body.results).toHaveLength(1);
	expect(outcome.highlight.body.results[0].tokens.length).toBeGreaterThan(0);
});
