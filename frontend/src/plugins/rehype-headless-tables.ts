import { visit } from "unist-util-visit";
import type { RehypePlugin } from "@astrojs/markdown-remark";
import { dropEmptyHead } from "../lib/headless-table";

export const rehypeHeadlessTables: RehypePlugin = () => {
	return (tree) => {
		visit(tree, "element", (node) => {
			if (node.tagName === "table") dropEmptyHead(node);
		});
	};
};
