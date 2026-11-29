import { errorCause, type ErrorCause, type Failure } from "./error-causes";

export type MediaKind = "image" | "video";

export type SettleTarget = "gap" | "gallery" | "blank-image" | "blank-video";

export type AlbumBlock = "carousel" | "gallery";

export type AppendTarget = "carousel" | "blank-item";

export type Member =
	| { status: "pending" }
	| { status: "done"; kind: MediaKind }
	| { status: "failed"; name: string; failure: Failure }
	| { status: "canceled" };

export type Placement = "insert" | "fill" | "after" | "replace";

export type Insert = {
	block: MediaKind | AlbumBlock;
	items: number[];
	placement: Placement;
};

export type FailedCard = { index: number; cause: ErrorCause };

export type Outcome = { insert: Insert | null; failed: FailedCard[] };

export type AppendStep = { index: number; placement: "fill" | "append" };

export type AppendProgress = {
	steps: AppendStep[];
	failed: FailedCard[];
	next: number;
	blankOpen: boolean;
};

type Done = { index: number; kind: MediaKind };

const settled = (member: Member) => member.status !== "pending";

const failedCard = (member: Member, index: number): FailedCard[] =>
	member.status === "failed"
		? [{ index, cause: errorCause(member.failure, member.name) }]
		: [];

const doneOf = (members: Member[]): Done[] =>
	members.flatMap((member, index) =>
		member.status === "done" ? [{ index, kind: member.kind }] : [],
	);

const single = ({ index, kind }: Done, placement: Placement): Insert => ({
	block: kind,
	items: [index],
	placement,
});

const carousel = (done: Done[], placement: Placement): Insert => ({
	block: "carousel",
	items: done.map(({ index }) => index),
	placement,
});

const asGallery = (done: Done[]): Insert | null =>
	done.length ? { ...carousel(done, "insert"), block: "gallery" } : null;

const asGap = (done: Done[], placement: "insert" | "after") => {
	if (!done.length) return null;
	return done.length === 1
		? single(done[0], placement)
		: carousel(done, placement);
};

const onBlankImage = (done: Done[]) => {
	if (done.length > 1) return carousel(done, "replace");
	if (!done.length) return null;
	return single(done[0], done[0].kind === "image" ? "fill" : "after");
};

const onBlankVideo = (done: Done[]) =>
	done.length === 1 && done[0].kind === "video"
		? single(done[0], "fill")
		: asGap(done, "after");

const INSERTS: Record<SettleTarget, (done: Done[]) => Insert | null> = {
	gap: (done) => asGap(done, "insert"),
	gallery: asGallery,
	"blank-image": onBlankImage,
	"blank-video": onBlankVideo,
};

export const isAlbumBlock = (block: Insert["block"]): block is AlbumBlock =>
	block === "carousel" || block === "gallery";

export const settleBatch = (
	target: SettleTarget,
	members: Member[],
): Outcome | null => {
	if (!members.every(settled)) return null;
	return {
		insert: INSERTS[target](doneOf(members)),
		failed: members.flatMap(failedCard),
	};
};

export const startAppend = (target: AppendTarget) => ({
	next: 0,
	blankOpen: target === "blank-item",
});

export const advanceAppend = (
	members: Member[],
	{ next, blankOpen }: { next: number; blankOpen: boolean },
): AppendProgress => {
	const steps: AppendStep[] = [];
	const failed: FailedCard[] = [];
	let index = next;
	let open = blankOpen;
	for (; index < members.length && settled(members[index]); index++) {
		const member = members[index];
		failed.push(...failedCard(member, index));
		if (member.status !== "done") continue;
		steps.push({ index, placement: open ? "fill" : "append" });
		open = false;
	}
	return { steps, failed, next: index, blankOpen: open };
};
