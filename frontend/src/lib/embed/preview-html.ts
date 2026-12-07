const ENTITIES: Record<string, string> = {
	amp: "&",
	lt: "<",
	gt: ">",
	quot: '"',
	apos: "'",
	nbsp: " ",
};

export const decode = (text: string) =>
	text
		.replace(/&#x([0-9a-f]+);/gi, (_, hex) =>
			String.fromCodePoint(parseInt(hex, 16)),
		)
		.replace(/&#([0-9]+);/g, (_, digits) =>
			String.fromCodePoint(parseInt(digits, 10)),
		)
		.replace(
			/&([a-z]+);/gi,
			(match, name) => ENTITIES[name.toLowerCase()] ?? match,
		)
		.replace(/\s+/g, " ")
		.trim();

export const meta = (
	html: string,
	kind: "name" | "property",
	value: string,
) => {
	for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
		const key = new RegExp(`\\b${kind}\\s*=\\s*["']([^"']*)["']`, "i").exec(
			tag,
		)?.[1];
		if (key?.toLowerCase() !== value) continue;
		const found = /\bcontent\s*=\s*"([^"]*)"|\bcontent\s*=\s*'([^']*)'/i.exec(
			tag,
		);
		if (found) return decode(found[1] ?? found[2] ?? "");
	}
	return undefined;
};

export const pageTitle = (html: string) =>
	decode(/<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? "");
