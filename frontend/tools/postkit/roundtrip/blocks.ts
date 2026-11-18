import {
	Fragment,
	type Node as PmNode,
} from "blog.hloth.dev-editor/src/mdx-doc";
import { schema } from "blog.hloth.dev-editor/src/mdx-doc/schema";

export const docWith = (children: PmNode[]) =>
	schema.nodes.doc.create(null, Fragment.fromArray(children));
