import type { Settled } from "./batch-summary";
import type { Live } from "./batch-progress";
import { isSettled } from "./machine";
import { summarizeBatch, trackBatch } from "./batch";

export { dismissFailure } from "./batch";

const batches = new Map<string, Map<string, Live | null>>();

const known = (members: Map<string, Live | null>) =>
	[...members.values()].filter((member): member is Live => member !== null);

const settle = (batch: string, retry: (id: string) => void) => {
	const members = batches.get(batch);
	if (!members) return;
	const live = known(members);
	if (
		live.length < members.size ||
		!live.every(({ state }) => isSettled(state))
	)
		return trackBatch(batch, live);
	batches.delete(batch);
	summarizeBatch(batch, live, retry);
};

export const joinBatch = (batch: string, id: string) => {
	const members = batches.get(batch) ?? new Map<string, Live | null>();
	members.set(id, null);
	batches.set(batch, members);
};

export const recordInBatch = (
	batch: string,
	member: Settled & { id: string },
	retry: (id: string) => void,
) => {
	const members = batches.get(batch);
	if (!members?.has(member.id)) return;
	members.set(member.id, member);
	settle(batch, retry);
};

export const leaveBatch = (
	batch: string,
	id: string,
	retry: (id: string) => void,
) => {
	if (!batches.get(batch)?.delete(id)) return;
	settle(batch, retry);
};
