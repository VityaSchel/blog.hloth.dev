import type { BlankCopy } from "./states";

type Item = { kind: string; type: string };

const NOUNS: Record<string, [string, string]> = {
	image: ["image", "images"],
	video: ["video", "videos"],
	file: ["file", "files"],
};

const ONLY: Record<string, string> = {
	image: "Images only",
	video: "Videos only",
};

const mediaOf = (type: string) =>
	type.startsWith("image/")
		? "image"
		: type.startsWith("video/")
			? "video"
			: null;

export const dropHint = (
	items: readonly Item[],
	copy: BlankCopy,
): { text: string; invalid: boolean } | null => {
	if (copy.run !== "pick" || !items.length) return null;
	const kinds = items.map((item) =>
		item.kind === "file" ? mediaOf(item.type) : null,
	);
	if (kinds.some((kind) => kind === null))
		return { text: "Drop to add files", invalid: false };
	const accept = copy.accept ?? "image";
	if (accept !== "media" && kinds.some((kind) => kind !== accept))
		return { text: ONLY[accept], invalid: true };
	const same = kinds.every((kind) => kind === kinds[0]);
	const [one, many] = NOUNS[same ? kinds[0]! : "file"];
	const count = items.length;
	return {
		text: `Drop to add ${count} ${count === 1 ? one : many}`,
		invalid: false,
	};
};
