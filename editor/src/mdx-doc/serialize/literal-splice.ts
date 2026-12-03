import type { JsxAttribute } from "../attributes";
import { literalSpan, stringLiteral } from "../string-literal";

export const literalSplice = (
	raw: string,
	original: JsxAttribute,
	replacement: JsxAttribute,
): string | null => {
	if (original.kind !== "expression" || replacement.kind !== "expression")
		return null;
	const before = stringLiteral(original.value);
	const after = stringLiteral(replacement.value);
	if (!before || !after) return null;
	if (before.lead !== after.lead || before.trail !== after.trail) return null;
	const old = literalSpan(before, original.value);
	const open = raw.indexOf("{");
	const at = raw.indexOf(old, open);
	if (open < 0 || at < 0 || raw.indexOf(old, at + 1) >= 0) return null;
	return `${raw.slice(0, at)}${literalSpan(after, replacement.value)}${raw.slice(at + old.length)}`;
};
