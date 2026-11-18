import type { Settled } from "./batch-summary";
import { summarizeBatch } from "./batch";

const batches = new Map<string, Map<string, Settled | null>>();

const settle = (batch: string, retry: (id: string) => void) => {
	const members = batches.get(batch);
	if (!members || [...members.values()].includes(null)) return;
	batches.delete(batch);
	if (members.size) summarizeBatch([...members.values()] as Settled[], retry);
};

export const joinBatch = (batch: string, id: string) => {
	const members = batches.get(batch) ?? new Map<string, Settled | null>();
	members.set(id, null);
	batches.set(batch, members);
};

export const recordInBatch = (
	batch: string,
	member: Settled & { id: string },
	retry: (id: string) => void,
) => {
	const members = batches.get(batch);
	if (!members) return;
	members.set(member.id, member);
	settle(batch, retry);
};

export const leaveBatch = (
	batch: string,
	id: string,
	retry: (id: string) => void,
) => {
	batches.get(batch)?.delete(id);
	settle(batch, retry);
};
