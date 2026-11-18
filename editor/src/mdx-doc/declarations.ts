import type { Root } from "mdast";
import type { Program } from "estree";
import type { Node as PmNode } from "prosemirror-model";
import { jsxAttributes, type JsxAttribute } from "./attributes";

export type Declarations = {
	imports: Map<string, string>;
	definitions: Map<string, string>;
};

export type Names = Record<keyof Declarations, Set<string>>;

const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;

export const importStatement = (identifier: string, specifier: string) =>
	`import ${identifier} from ${JSON.stringify(specifier)};`;

export const declarationsOf = (tree: Root): Declarations => {
	const imports = new Map<string, string>();
	const definitions = new Map<string, string>();
	for (const node of tree.children) {
		if (node.type === "mdxjsEsm") {
			const program = node.data?.estree as Program | undefined;
			for (const statement of program?.body ?? [])
				if (statement.type === "ImportDeclaration")
					for (const specifier of statement.specifiers)
						imports.set(
							specifier.local.name,
							importStatement(
								specifier.local.name,
								String(statement.source.value),
							),
						);
		}
		if (node.type === "definition") {
			const title = node.title ? ` ${JSON.stringify(node.title)}` : "";
			definitions.set(
				node.identifier,
				`[${node.label ?? node.identifier}]: ${node.url}${title}`,
			);
		}
	}
	return { imports, definitions };
};

export const declaredIn = (text: string): Names => {
	const imports = new Set<string>();
	const definitions = new Set<string>();
	for (const [, identifier] of text.matchAll(/^import\s+(\w+)\s+from\s+.+$/gm))
		imports.add(identifier);
	for (const [, label] of text.matchAll(/^\[([^\]]+)\]:\s+.+$/gm))
		definitions.add(label.toLowerCase());
	return { imports, definitions };
};

export const referencedBy = (node: PmNode): Names => {
	const imports = new Set<string>();
	const definitions = new Set<string>();
	const scanAttributes = (attributes: JsxAttribute[]) => {
		for (const attribute of attributes)
			if (attribute.kind === "expression" && IDENTIFIER.test(attribute.value))
				imports.add(attribute.value);
	};
	node.descendants((child) => {
		scanAttributes(jsxAttributes(child));
		for (const mark of child.marks) {
			scanAttributes(jsxAttributes(mark));
			if (mark.type.name === "linkReference")
				definitions.add(String(mark.attrs.identifier));
		}
	});
	scanAttributes(jsxAttributes(node));
	return { imports, definitions };
};
