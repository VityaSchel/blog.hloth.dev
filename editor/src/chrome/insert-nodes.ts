import type { Node as PmNode } from "prosemirror-model";
import { schema } from "../mdx-doc/schema";
import { createTable } from "./tables";
import { componentByName } from "./insert-components";

const { nodes } = schema;

const paragraph = () => nodes.paragraph.create();

export const headingNode = (depth: number) => () =>
	nodes.heading.create({ depth });

export const listNode = (ordered: boolean) => () =>
	nodes.list.create(
		{ ordered, start: ordered ? 1 : null },
		nodes.listItem.create(null, paragraph()),
	);

export const quoteNode = () => nodes.blockquote.create(null, paragraph());

export const codeNode = () => nodes.codeBlock.create();

export const tableNode = () => createTable(3, 3);

export const dividerNode = () => nodes.thematicBreak.create();

export const componentNodeOf = (name: string) => (): PmNode =>
	componentByName(name);
