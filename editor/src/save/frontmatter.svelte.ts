import { clientId } from "./transport";

export const createFrontmatterSaver = (slug: string, initial: string) => {
	const state = $state({ raw: initial, pending: 0, failed: false });
	let chain = Promise.resolve();

	const post = async (raw: string) => {
		const response = await fetch("/_editor/frontmatter", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ slug, raw, client: clientId }),
			keepalive: true,
		});
		state.failed = !response.ok;
	};

	let timer: ReturnType<typeof setTimeout> | undefined;
	let queued = "";

	const send = () => {
		const raw = queued;
		chain = chain
			.then(() => post(raw))
			.catch(() => {
				state.failed = true;
			})
			.finally(() => {
				state.pending -= 1;
			});
	};

	const set = (next: string) => {
		if (next === state.raw) return;
		state.raw = next;
		queued = next;
		if (!timer) state.pending += 1;
		clearTimeout(timer);
		timer = setTimeout(() => {
			timer = undefined;
			send();
		}, 300);
	};

	const flush = () => {
		if (!timer) return;
		clearTimeout(timer);
		timer = undefined;
		send();
	};

	const seed = (raw: string) => (state.raw = raw);

	return { state, set, seed, flush };
};
