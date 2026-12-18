import { describe, expect, test } from "bun:test";
import {
	quoteString,
	stringLiteral,
	type Quote,
} from "../src/mdx-doc/string-literal";
import { literalValue } from "../src/host/literal";

describe("reading a string literal expression", () => {
	test.each([
		['"Rough translation:\\n\\nline"', "Rough translation:\n\nline"],
		["'it\\'s \"quoted\"\\nnext'", 'it\'s "quoted"\nnext'],
		["`Rough translation:\\nline`", "Rough translation:\nline"],
		["`raw\nbreak`", "raw\nbreak"],
		['"a\\\\b\\tc"', "a\\b\tc"],
		['"\\x41\\u0042\\u{1F600}"', "AB😀"],
		['"one \\\nline"', "one line"],
		['"nul\\0"', "nul\0"],
		['"“curly”, ¹ and }{"', "“curly”, ¹ and }{"],
		['"\\$\\`\\q"', "$`q"],
	])("%j reads as the published text", (expression, text) => {
		expect(stringLiteral(expression)?.text).toBe(text);
		expect(literalValue(expression)).toBe(text);
	});

	test("the multi-line layout keeps its lead and trail apart from the text", () => {
		expect(stringLiteral('\n\t\t"a\\nb"\n\t')).toEqual({
			lead: "\n\t\t",
			quote: '"',
			text: "a\nb",
			trail: "\n\t",
		});
	});

	test.each([
		"name",
		'"a" + "b"',
		"`x${name}`",
		'"a" // note',
		'"\\1"',
		'"unterminated',
		'"raw\nbreak"',
		"",
	])("%j is code, not plain text", (expression) => {
		expect(stringLiteral(expression)).toBeNull();
	});
});

const TRICKY = [
	"",
	"plain",
	"two\nlines",
	'say "hi"',
	"it's",
	"back\\slash\\n",
	"tick ` and ${x} and $ alone",
	"\n\nleading and trailing\n",
	"carriage\rreturn",
	"emoji 😀 and “curly” quotes",
	"braces } { inside",
	"nb sp, zero​width, tab\tand nul\u0000",
];

describe("writing a string literal", () => {
	test.each([
		['"', 'a "b"\nc\\d', '"a \\"b\\"\\nc\\\\d"'],
		["'", 'it\'s "x"\nok', "'it\\'s \"x\"\\nok'"],
		["`", "a `b` ${c} $d\ne", "`a \\`b\\` \\${c} $d\\ne`"],
		['"', "Session ID ↔ Blinded ", '"Session ID\\xA0↔\\xA0Blinded\\u2028"'],
	] as [Quote, string, string][])(
		"%s escapes its own quote, backslashes, line breaks and invisible characters",
		(quote, text, literal) => {
			expect(quoteString(text, quote)).toBe(literal);
		},
	);

	test.each(["'", '"', "`"] as Quote[])(
		"%s literals read back as written, in Postkit and in MDX",
		(quote) => {
			for (const text of TRICKY) {
				const literal = quoteString(text, quote);
				expect(literal).not.toMatch(/[\n\r]/);
				expect(stringLiteral(literal)?.text).toBe(text);
				expect(literalValue(literal)).toBe(text);
			}
		},
	);
});
