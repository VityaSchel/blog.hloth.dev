import { attributeLiteral, type JsxAttribute } from "../attributes";

const quoted = (value: string): string => {
	if (!value.includes('"')) return `"${attributeLiteral(value)}"`;
	if (!value.includes("'")) return `'${attributeLiteral(value)}'`;
	return `{${JSON.stringify(value)}}`;
};

export const attributeText = (attribute: JsxAttribute): string => {
	switch (attribute.kind) {
		case "boolean":
			return attribute.name;
		case "string":
			return `${attribute.name}=${quoted(attribute.value)}`;
		case "expression":
			return `${attribute.name}={${attribute.value}}`;
		case "spread":
			return `{...${attribute.value}}`;
	}
};

export const attributeKey = (attribute: JsxAttribute): string =>
	attribute.kind === "spread" ? `...${attribute.value}` : attribute.name;
