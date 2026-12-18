import type { UploadState } from "./machine";
import type { UploadNoun } from "../feedback/toast-catalog";

export type Settled = {
	name: string;
	file: File;
	state: UploadState;
	id?: string;
};

export type Failed = Settled & {
	id: string;
	state: Extract<UploadState, { phase: "failed" }>;
};

export type BatchToast =
	| { kind: "added"; count: number; name: string; noun: UploadNoun }
	| { kind: "failed"; member: Failed };

export type Sight = {
	landedOffScreen: (ids: string[]) => boolean;
	cardOffScreen: (id: string) => boolean;
};

const IMAGE_NAME = /\.(jpe?g|heic|heif|png|webp|gif|avif|tiff?)$/i;
const VIDEO_NAME = /\.(mov|mp4|m4v|webm|mkv)$/i;

const kindOf = ({ type, name }: File): UploadNoun => {
	if (type.startsWith("image/") || IMAGE_NAME.test(name)) return "image";
	if (type.startsWith("video/") || VIDEO_NAME.test(name)) return "video";
	return "file";
};

export const nounOf = (members: Settled[]): UploadNoun => {
	const kinds = new Set(members.map(({ file }) => kindOf(file)));
	return kinds.size === 1 ? [...kinds][0] : "file";
};

const isFailed = (member: Settled): member is Failed =>
	member.state.phase === "failed" && member.id !== undefined;

export const addedIds = (members: Settled[]) =>
	members.flatMap(({ id, state }) =>
		state.phase === "done" && id ? [id] : [],
	);

export const batchToasts = (members: Settled[], sight: Sight) => {
	const added = members.filter(({ state }) => state.phase === "done");
	const ids = addedIds(members);
	const toasts: BatchToast[] =
		added.length && ids.length && sight.landedOffScreen(ids)
			? [
					{
						kind: "added",
						count: added.length,
						name: added[0].name,
						noun: nounOf(added),
					},
				]
			: [];
	for (const member of members.filter(isFailed))
		if (sight.cardOffScreen(member.id)) toasts.push({ kind: "failed", member });
	return toasts;
};
