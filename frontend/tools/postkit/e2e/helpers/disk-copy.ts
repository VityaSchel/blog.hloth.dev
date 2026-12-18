import { copyFile, stat } from "node:fs/promises";

const sizeOf = (file: string) =>
	stat(file).then(
		(info) => info.size,
		() => -1,
	);

export const copyChanged = async (from: string, to: string) => {
	if ((await sizeOf(from)) === (await sizeOf(to))) return false;
	await copyFile(from, to);
	return true;
};
