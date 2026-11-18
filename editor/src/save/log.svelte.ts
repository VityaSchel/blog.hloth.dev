import type { Node as PmNode } from "prosemirror-model";
import { ReplaceStep } from "prosemirror-transform";
import { Slice } from "prosemirror-model";
import type { Transaction } from "prosemirror-state";
import { docHash } from "../mdx-doc/hash";
import { ADOPT_META } from "./adopt";
import {
	beaconSave,
	clientId,
	newSaveId,
	postSave,
	UPLOAD_META,
	type SaveResponse,
} from "./transport";

export type SaveState =
	| "idle"
	| "saving"
	| "saved"
	| "conflict"
	| "diverged"
	| "error"
	| "offline";

type SaveLogOptions = {
	slug: string;
	version: number;
	onConflict: () => void;
};

const SAVE_DELAY_MS = 300;
const RETRY_MS = [1000, 2000, 4000, 8000];

export const createSaveLog = (options: SaveLogOptions) => {
	const state = $state({
		value: "idle" as SaveState,
		version: options.version,
		dirty: false,
	});
	let pending: unknown[] = [];
	let inFlight: unknown[] = [];
	let latestDoc: PmNode | undefined;
	let uploads: string[] = [];
	let uploadsInFlight: string[] = [];
	let timer: ReturnType<typeof setTimeout> | undefined;
	let generation = 0;
	let retries = 0;

	const updateDirty = () =>
		(state.dirty = pending.length > 0 || inFlight.length > 0);

	const schedule = (delay: number) => {
		clearTimeout(timer);
		timer = setTimeout(() => void flush(), delay);
	};

	const record = (transactions: readonly Transaction[], doc: PmNode) => {
		for (const transaction of transactions) {
			const upload: unknown = transaction.getMeta(UPLOAD_META);
			if (typeof upload === "string") uploads.push(upload);
		}
		const changed = transactions.filter(
			(transaction) =>
				transaction.docChanged && !transaction.getMeta(ADOPT_META),
		);
		if (!changed.length) return;
		for (const transaction of changed)
			pending.push(...transaction.steps.map((step) => step.toJSON()));
		latestDoc = doc;
		updateDirty();
		schedule(SAVE_DELAY_MS);
	};

	const settle = (response: SaveResponse) => {
		if (response.status === "saved") {
			state.version = response.version;
			state.value = pending.length ? "saving" : "saved";
			retries = 0;
			return;
		}
		if (response.status === "unreachable") {
			state.value = response.message.startsWith("TypeError")
				? "offline"
				: "error";
			schedule(RETRY_MS[Math.min(retries++, RETRY_MS.length - 1)]);
			return;
		}
		state.value = response.status === "invalid" ? "diverged" : response.status;
		options.onConflict();
	};

	const flush = async () => {
		if (inFlight.length || !pending.length || !latestDoc) return;
		const sent = generation;
		inFlight = pending;
		pending = [];
		uploadsInFlight = uploads;
		uploads = [];
		state.value = "saving";
		const response = await postSave({
			slug: options.slug,
			version: state.version,
			steps: inFlight,
			hash: docHash(latestDoc),
			saveId: newSaveId(),
			client: clientId,
			uploads: uploadsInFlight,
		});
		if (response.status !== "saved") uploads = [...uploadsInFlight, ...uploads];
		uploadsInFlight = [];
		if (sent !== generation) return;
		if (response.status !== "saved") pending = [...inFlight, ...pending];
		inFlight = [];
		settle(response);
		updateDirty();
		if (pending.length && response.status === "saved") void flush();
	};

	const beacon = () => {
		if (!pending.length || !latestDoc) return;
		beaconSave({
			slug: options.slug,
			version: state.version + inFlight.length,
			steps: pending,
			hash: docHash(latestDoc),
			saveId: newSaveId(),
			client: clientId,
			uploads: [...uploadsInFlight, ...uploads],
		});
		pending = [];
		uploads = [];
		updateDirty();
	};

	const reset = (next: { version: number }) => {
		clearTimeout(timer);
		generation += 1;
		pending = [];
		inFlight = [];
		retries = 0;
		state.version = next.version;
		state.value = "idle";
		updateDirty();
	};

	const replaceWith = (
		server: { version: number; doc: PmNode },
		local: PmNode,
	) => {
		reset(server);
		const step = new ReplaceStep(
			0,
			server.doc.content.size,
			new Slice(local.content, 0, 0),
		);
		pending = [step.toJSON()];
		latestDoc = local;
		updateDirty();
		void flush();
	};

	return { state, record, flush, beacon, reset, replaceWith };
};
