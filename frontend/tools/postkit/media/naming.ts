import { createHash } from "node:crypto";

export const contentName = async (
	sourcePath: string,
	settings: unknown,
	extension: string,
): Promise<string> => {
	const hash = createHash("sha256");
	hash.update(await Bun.file(sourcePath).bytes());
	hash.update(JSON.stringify(settings));
	return `${hash.digest("hex").slice(0, 16)}.${extension}`;
};

export const variantFileName = (fileName: string, width: number | null) =>
	width === null ? fileName : fileName.replace(/(\.[^./]+)$/, `-${width}w$1`);
