export type Quote = '"' | "'" | "`";

export type StringLiteral = {
	lead: string;
	quote: Quote;
	text: string;
	trail: string;
};

type Escape = { text: string; end: number };

const SIMPLE: Record<string, string> = {
	n: "\n",
	r: "\r",
	t: "\t",
	b: "\b",
	f: "\f",
	v: "\v",
};

const CONTINUATION = /^(?:\r\n|[\n\r\u2028\u2029])/;
const HEX2 = /^[\dA-Fa-f]{2}/;
const HEX4 = /^[\dA-Fa-f]{4}/;
const BRACED = /^\{([\dA-Fa-f]+)\}/;

const codeEscape = (rest: string): Escape | null => {
	const braced = BRACED.exec(rest);
	if (braced) {
		const point = parseInt(braced[1], 16);
		return point > 0x10ffff
			? null
			: { text: String.fromCodePoint(point), end: braced[0].length };
	}
	const four = HEX4.exec(rest);
	return four
		? { text: String.fromCharCode(parseInt(four[0], 16)), end: 4 }
		: null;
};

const escapeAt = (source: string, at: number): Escape | null => {
	const rest = source.slice(at);
	const continuation = CONTINUATION.exec(rest);
	if (continuation) return { text: "", end: at + continuation[0].length };
	const char = rest[0];
	if (char === undefined) return null;
	if (Object.hasOwn(SIMPLE, char)) return { text: SIMPLE[char], end: at + 1 };
	if (char === "0" && !/\d/.test(rest[1] ?? ""))
		return { text: "\0", end: at + 1 };
	if (/\d/.test(char)) return null;
	if (char === "x") {
		const hex = HEX2.exec(rest.slice(1));
		return hex
			? { text: String.fromCharCode(parseInt(hex[0], 16)), end: at + 3 }
			: null;
	}
	if (char === "u") {
		const code = codeEscape(rest.slice(1));
		return code && { text: code.text, end: at + 1 + code.end };
	}
	const point = String.fromCodePoint(rest.codePointAt(0)!);
	return { text: point, end: at + point.length };
};

const LEAD = /^\s*/;

export const stringLiteral = (expression: string): StringLiteral | null => {
	const lead = LEAD.exec(expression)![0];
	const quote = expression[lead.length];
	if (quote !== '"' && quote !== "'" && quote !== "`") return null;
	const template = quote === "`";
	let text = "";
	let at = lead.length + 1;
	while (at < expression.length) {
		const char = expression[at];
		if (char === quote) {
			const trail = expression.slice(at + 1);
			return /^\s*$/.test(trail) ? { lead, quote, text, trail } : null;
		}
		if (char === "\\") {
			const escape = escapeAt(expression, at + 1);
			if (!escape) return null;
			text += escape.text;
			at = escape.end;
		} else if (template && char === "$" && expression[at + 1] === "{") {
			return null;
		} else if (char === "\n" || char === "\r") {
			if (!template) return null;
			text += "\n";
			at += expression.startsWith("\r\n", at) ? 2 : 1;
		} else {
			text += char;
			at += 1;
		}
	}
	return null;
};

const ESCAPED: Record<string, string> = {
	"\\": "\\\\",
	"\n": "\\n",
	"\r": "\\r",
	"\t": "\\t",
};

const SPECIAL =
	"\\\\\\n\\r\\t\\0-\\x08\\x0b\\x0c\\x0e-\\x1f\\x7f-\\xa0\\u2028\\u2029\\ufeff";

const PATTERNS: Record<Quote, RegExp> = {
	'"': new RegExp(`[${SPECIAL}"]`, "g"),
	"'": new RegExp(`[${SPECIAL}']`, "g"),
	"`": new RegExp(`[${SPECIAL}\`]|\\$(?=\\{)`, "g"),
};

const hexEscape = (char: string) => {
	const code = char.charCodeAt(0);
	const digits = code.toString(16).toUpperCase();
	return code < 0x100
		? `\\x${digits.padStart(2, "0")}`
		: `\\u${digits.padStart(4, "0")}`;
};

const escapeChar = (char: string, quote: Quote) =>
	ESCAPED[char] ??
	(char === quote || char === "$" ? `\\${char}` : hexEscape(char));

export const quoteString = (text: string, quote: Quote) => {
	const body = text.replace(PATTERNS[quote], (char) => escapeChar(char, quote));
	return `${quote}${body}${quote}`;
};

export const literalSpan = (literal: StringLiteral, expression: string) =>
	expression.slice(
		literal.lead.length,
		expression.length - literal.trail.length,
	);
