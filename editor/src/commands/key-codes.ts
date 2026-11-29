const PUNCTUATION: Record<string, string> = {
	"/": "Slash",
	"?": "Slash",
	"\\": "Backslash",
	"|": "Backslash",
	"[": "BracketLeft",
	"{": "BracketLeft",
	"]": "BracketRight",
	"}": "BracketRight",
	".": "Period",
	">": "Period",
	",": "Comma",
	"<": "Comma",
	";": "Semicolon",
	":": "Semicolon",
	"'": "Quote",
	'"': "Quote",
	"`": "Backquote",
	"~": "Backquote",
	"-": "Minus",
	_: "Minus",
	"=": "Equal",
	"+": "Equal",
};

const SHIFTED_DIGITS = ")!@#$%^&*(";

const OPTION_LAYER: Record<string, string> = {
	"¡": "Digit1",
	"™": "Digit2",
	"£": "Digit3",
	"¢": "Digit4",
	"∞": "Digit5",
	"§": "Digit6",
	"¶": "Digit7",
	"•": "Digit8",
	ª: "Digit9",
	º: "Digit0",
	"⁄": "Digit1",
	"€": "Digit2",
	"‹": "Digit3",
	"›": "Digit4",
	ﬁ: "Digit5",
	ﬂ: "Digit6",
	"‡": "Digit7",
	"°": "Digit8",
	"·": "Digit9",
	"‚": "Digit0",
	"–": "Minus",
	"—": "Minus",
	"≠": "Equal",
	"±": "Equal",
	"“": "BracketLeft",
	"‘": "BracketRight",
	"«": "Backslash",
	"…": "Semicolon",
	æ: "Quote",
	"≤": "Comma",
	"≥": "Period",
	"÷": "Slash",
	å: "KeyA",
	"∫": "KeyB",
	ç: "KeyC",
	"∂": "KeyD",
	ƒ: "KeyF",
	"©": "KeyG",
	"˙": "KeyH",
	"∆": "KeyJ",
	"˚": "KeyK",
	"¬": "KeyL",
	µ: "KeyM",
	ø: "KeyO",
	π: "KeyP",
	œ: "KeyQ",
	"®": "KeyR",
	ß: "KeyS",
	"†": "KeyT",
	"√": "KeyV",
	"∑": "KeyW",
	"≈": "KeyX",
	"¥": "KeyY",
	Ω: "KeyZ",
};

const RUSSIAN = "йцукенгшщзхъфывапролджэячсмитьбюё";
const RUSSIAN_CODES = [
	..."qwertyuiop".split("").map((letter) => `Key${letter.toUpperCase()}`),
	"BracketLeft",
	"BracketRight",
	..."asdfghjkl".split("").map((letter) => `Key${letter.toUpperCase()}`),
	"Semicolon",
	"Quote",
	..."zxcvbnm".split("").map((letter) => `Key${letter.toUpperCase()}`),
	"Comma",
	"Period",
	"Backquote",
];

export const codeFromKey = (key: string): string | undefined => {
	if (key.length !== 1) return undefined;
	const lower = key.toLowerCase();
	if (/^[a-z]$/.test(lower)) return `Key${lower.toUpperCase()}`;
	if (/^\d$/.test(key)) return `Digit${key}`;
	const shifted = SHIFTED_DIGITS.indexOf(key);
	if (shifted !== -1) return `Digit${shifted}`;
	const russian = RUSSIAN.indexOf(lower);
	if (russian !== -1) return RUSSIAN_CODES[russian];
	return PUNCTUATION[key] ?? OPTION_LAYER[key];
};

export const physicalCode = (event: Pick<KeyboardEvent, "key" | "code">) =>
	event.code && event.code !== "Unidentified"
		? event.code
		: (codeFromKey(event.key) ?? "");

const BASE_KEYS: Record<string, string> = Object.fromEntries(
	Object.entries(PUNCTUATION).filter(([key]) => !/[?|{}>:<"~_+]/.test(key)),
);

export const keyOfCode = (code: string): string | undefined => {
	const letter = /^Key([A-Z])$/.exec(code);
	if (letter) return letter[1].toLowerCase();
	const digit = /^Digit(\d)$/.exec(code);
	if (digit) return digit[1];
	return Object.entries(BASE_KEYS).find(([, value]) => value === code)?.[0];
};
