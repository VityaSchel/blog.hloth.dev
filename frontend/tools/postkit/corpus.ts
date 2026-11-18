import { globSync, readFileSync } from "node:fs";
import path from "node:path";

export const contentRoot = path.resolve(
	import.meta.dirname,
	"../../src/content",
);

type Post = { slug: string; file: string; source: string };

export const readPost = (slug: string): Post => {
	const file = path.join(contentRoot, slug, "index.mdx");
	return { slug, file, source: readFileSync(file, "utf8") };
};

export const posts = (): Post[] =>
	globSync("{blog,drafts}/*/index.mdx", { cwd: contentRoot })
		.sort()
		.map((relative) => readPost(path.dirname(relative)));
