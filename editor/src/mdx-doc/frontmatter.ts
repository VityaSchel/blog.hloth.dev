import { load } from "js-yaml";

type FrontmatterFields = Record<string, unknown>;

const hasDocument = (raw: string) =>
	raw.split("\n").some((line) => {
		const trimmed = line.trim();
		return trimmed !== "" && !trimmed.startsWith("#");
	});

export const readFrontmatter = (raw: string): FrontmatterFields => {
	if (!hasDocument(raw)) return {};
	const parsed = load(raw);
	return parsed && typeof parsed === "object"
		? (parsed as FrontmatterFields)
		: {};
};

const formatScalar = (value: string | number | boolean): string =>
	typeof value === "string" ? JSON.stringify(value) : String(value);

const lineOf = (key: string) => new RegExp(`^(${key}:[ \\t]*)(.*)$`, "m");

export const setFrontmatterField = (
	raw: string,
	key: string,
	value: string | number | boolean | undefined,
): string => {
	const pattern = lineOf(key);
	if (value === undefined)
		return raw.replace(new RegExp(`^${key}:.*\\n?`, "m"), "");
	if (pattern.test(raw))
		return raw.replace(
			pattern,
			(_match, prefix) => prefix + formatScalar(value),
		);
	const separator = raw.length && !raw.endsWith("\n") ? "\n" : "";
	return `${raw}${separator}${key}: ${formatScalar(value)}`;
};
