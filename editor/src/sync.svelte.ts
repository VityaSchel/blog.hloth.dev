import { clientId } from "./save/transport";

import type { DocumentResult, WatchMessage } from "./api";

type SyncState = { external: DocumentResult | null };

export const fetchDocument = async (slug: string): Promise<DocumentResult> => {
	const response = await fetch(
		`/_editor/document?slug=${encodeURIComponent(slug)}`,
	);
	if (!response.ok) throw new Error(`postkit: document ${response.status}`);
	return response.json();
};

export const createWatcher = (slug: string) => {
	const state = $state<SyncState>({ external: null });
	const source = new EventSource(
		`/_editor/watch?slug=${encodeURIComponent(slug)}&client=${clientId}`,
	);
	let sequence = 0;

	source.onmessage = async (event) => {
		const message = JSON.parse(event.data) as WatchMessage;
		if (message.origin === "self") return;
		const mine = ++sequence;
		const latest = await fetchDocument(slug).catch(() => null);
		if (latest && mine === sequence) state.external = latest;
	};

	return {
		state,
		clear: () => (state.external = null),
		close: () => source.close(),
	};
};
