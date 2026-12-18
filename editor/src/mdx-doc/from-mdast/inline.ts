import type { PhrasingContent } from "mdast";
import type { Mark, Node as PmNode } from "prosemirror-model";
import { schema, componentNodeName, isComponentNode } from "../schema";
import { fromMdastAttributes } from "../attributes";
import { rawSource, sourceAttrs, type Context } from "./context";

const text = (value: string, marks: readonly Mark[]): PmNode[] =>
	value.length ? [schema.text(value, marks)] : [];

const wrapped = (
	node: { children: PhrasingContent[] },
	marks: readonly Mark[],
	mark: Mark,
	context: Context,
): PmNode[] => inlineFrom(node.children, context, [...marks, mark]);

export const inlineFrom = (
	children: PhrasingContent[],
	context: Context,
	marks: readonly Mark[] = [],
): PmNode[] =>
	children.flatMap((child): PmNode[] => {
		switch (child.type) {
			case "text":
				return text(child.value, marks);
			case "inlineCode":
				return text(child.value, [...marks, schema.marks.code.create()]);
			case "strong":
				return wrapped(child, marks, schema.marks.strong.create(), context);
			case "emphasis":
				return wrapped(child, marks, schema.marks.emphasis.create(), context);
			case "delete":
				return wrapped(
					child,
					marks,
					schema.marks.strikethrough.create(),
					context,
				);
			case "link":
				return wrapped(
					child,
					marks,
					schema.marks.link.create({
						url: child.url,
						title: child.title ?? null,
					}),
					context,
				);
			case "linkReference":
				return wrapped(
					child,
					marks,
					schema.marks.linkReference.create({
						identifier: child.identifier,
						label: child.label ?? null,
						referenceType: child.referenceType,
					}),
					context,
				);
			case "mdxJsxTextElement": {
				const attributes = fromMdastAttributes(child.attributes);
				if (child.children.length)
					return wrapped(
						child,
						marks,
						schema.marks.jsx.create({ name: child.name, attributes }),
						context,
					);
				const typeName = child.name ? componentNodeName(child.name) : "";
				const type =
					isComponentNode(typeName) && schema.nodes[typeName].isInline
						? schema.nodes[typeName]
						: schema.nodes.jsxInline;
				return [
					type.create(
						{ name: child.name, attributes, ...sourceAttrs(child) },
						null,
						marks,
					),
				];
			}
			case "image":
				return [
					schema.nodes.inlineImage.create(
						{
							url: child.url,
							alt: child.alt ?? "",
							title: child.title ?? null,
							...sourceAttrs(child),
						},
						null,
						marks,
					),
				];
			case "break":
				return [schema.nodes.hardBreak.create(null, null, marks)];
			case "footnoteReference":
				return [
					schema.nodes.footnoteReference.create(
						{
							identifier: child.identifier,
							label: child.label ?? null,
							...sourceAttrs(child),
						},
						null,
						marks,
					),
				];
			default:
				return [
					schema.nodes.unknownInline.create({
						mdastType: child.type,
						value: rawSource(context, child),
						...sourceAttrs(child),
					}),
				];
		}
	});
