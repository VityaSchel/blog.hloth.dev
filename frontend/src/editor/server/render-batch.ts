import type { RenderItem, RenderOutcome } from "blog.hloth.dev-editor/src/api";

export type RenderBlock = (item: RenderItem) => Promise<RenderOutcome>;

const failure = (error: unknown): RenderOutcome => ({
	status: "error",
	message: String(error),
});

const settle = (render: RenderBlock, item: RenderItem) =>
	Promise.resolve()
		.then(() => render(item))
		.catch(failure);

const withDeadline = async (
	outcome: Promise<RenderOutcome>,
	timeoutMs: number,
): Promise<RenderOutcome> => {
	let timer: ReturnType<typeof setTimeout> | undefined;
	const deadline = new Promise<RenderOutcome>((resolve) => {
		timer = setTimeout(
			() => resolve({ status: "error", message: "render timed out" }),
			timeoutMs,
		);
	});
	try {
		return await Promise.race([outcome, deadline]);
	} finally {
		clearTimeout(timer);
	}
};

export const renderBatch = async (
	items: RenderItem[],
	render: RenderBlock,
	timeoutMs: number,
): Promise<Record<string, RenderOutcome>> => {
	const outcomes = await Promise.all(
		items.map((item) => withDeadline(settle(render, item), timeoutMs)),
	);
	return Object.fromEntries(
		items.map((item, index) => [item.key, outcomes[index]]),
	);
};
