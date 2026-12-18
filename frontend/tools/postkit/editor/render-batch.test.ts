import { afterEach, beforeEach, expect, test } from "bun:test";
import { experimental_AstroContainer } from "astro/container";
import { createComponent, render } from "astro/runtime/server/index.js";
import { renderBatch, type RenderBlock } from "$editor/server/render-batch";

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const Paragraph = createComponent(
	(_result: unknown, props: { text: string }) => render`<p>${props.text}</p>`,
);
const FailsLater = createComponent(async () => {
	await pause(5);
	throw new Error("Service argument must be provided for this URL");
});
const FailsAfterDeadline = createComponent(async () => {
	await pause(60);
	throw new Error("late failure");
});
const registry = { Paragraph, FailsLater, FailsAfterDeadline };

const container = await experimental_AstroContainer.create();
const renderBlock: RenderBlock = async (item) => ({
	status: "ok",
	html: await container.renderToString(
		registry[item.name as keyof typeof registry],
		{ props: { text: item.key } },
	),
});
const block = (key: string, name: keyof typeof registry) => ({
	key,
	name,
	attributes: [],
});

let escaped: unknown[] = [];
const record = (reason: unknown) => escaped.push(reason);
beforeEach(() => {
	escaped = [];
	process.on("unhandledRejection", record);
});
afterEach(() => {
	process.off("unhandledRejection", record);
});

test("a component that throws asynchronously fails only its own block", async () => {
	const results = await renderBatch(
		[
			block("before", "Paragraph"),
			block("broken", "FailsLater"),
			block("after", "Paragraph"),
		],
		renderBlock,
		1_000,
	);
	await pause(50);
	expect(escaped).toEqual([]);
	expect(results.broken).toEqual({
		status: "error",
		message: "Error: Service argument must be provided for this URL",
	});
	expect(results.before).toEqual({ status: "ok", html: "<p>before</p>" });
	expect(results.after).toEqual({ status: "ok", html: "<p>after</p>" });
});

test("a render rejecting after its deadline stays handled", async () => {
	const results = await renderBatch(
		[block("slow", "FailsAfterDeadline"), block("fast", "Paragraph")],
		renderBlock,
		20,
	);
	await pause(100);
	expect(escaped).toEqual([]);
	expect(results.slow).toEqual({
		status: "error",
		message: "render timed out",
	});
	expect(results.fast).toEqual({ status: "ok", html: "<p>fast</p>" });
});
