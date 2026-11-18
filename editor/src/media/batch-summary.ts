import { canRetry, type UploadState } from "./machine";

export type Settled = {
	name: string;
	file: File;
	state: UploadState;
	id?: string;
};

const IMAGE_NAME = /\.(jpe?g|heic|heif|png|webp|gif|avif|tiff?)$/i;
const VIDEO_NAME = /\.(mov|mp4|m4v|webm|mkv)$/i;

const kindOf = ({ type, name }: File) => {
	if (type.startsWith("image/") || IMAGE_NAME.test(name)) return "image";
	if (type.startsWith("video/") || VIDEO_NAME.test(name)) return "video";
	return "file";
};

const noun = (members: Settled[], count: number) => {
	const kinds = new Set(members.map(({ file }) => kindOf(file)));
	const base = kinds.size === 1 ? [...kinds][0] : "file";
	return count === 1 ? base : `${base}s`;
};

export const batchSummary = (members: Settled[]) => {
	const added = members.filter(({ state }) => state.phase === "done");
	const failed = members.filter(({ state }) => state.phase === "failed");
	const total = added.length + failed.length;
	if (!failed.length)
		return added.length > 1
			? {
					kind: "success" as const,
					title: `${added.length} ${noun(members, added.length)} added`,
				}
			: null;
	const [first] = failed;
	const reason = first.state.phase === "failed" ? first.state.message : "";
	const more = failed.length > 1 ? ` (+${failed.length - 1} more failed)` : "";
	return {
		kind: "error" as const,
		title:
			total === 1
				? `Couldn't add the ${noun(members, 1)}`
				: `${added.length} of ${total} ${noun(members, total)} added`,
		description: `${reason}${more}`,
		name: first.name,
		...(first.id ? { upload: first.id, retry: canRetry(first.state) } : {}),
	};
};
