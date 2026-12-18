import path from "node:path";
import { realPostFixture } from "./paths";

const IMPORTED = /from "\.\/([^"/]+)";/g;

export const storyMedia = (source: string): Record<string, string> =>
	Object.fromEntries(
		Array.from(source.matchAll(IMPORTED), ([, name]) => [
			name,
			path.join(realPostFixture, name),
		]),
	);
