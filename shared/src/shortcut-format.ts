export type Platform = "mac" | "other";

type Modifier = "ctrl" | "alt" | "shift" | "meta";

export type Shortcut = Record<Modifier | "mod", boolean> & { key: string };

export type ResolvedShortcut = Record<Modifier, boolean> & { key: string };

const ALIASES: Record<string, Modifier | "mod"> = {
	mod: "mod",
	cmd: "meta",
	command: "meta",
	meta: "meta",
	m: "meta",
	ctrl: "ctrl",
	control: "ctrl",
	c: "ctrl",
	alt: "alt",
	option: "alt",
	a: "alt",
	shift: "shift",
	s: "shift",
};

const ORDER: Modifier[] = ["ctrl", "alt", "shift", "meta"];

const CANONICAL: Record<Modifier, string> = {
	ctrl: "Ctrl",
	alt: "Alt",
	shift: "Shift",
	meta: "Meta",
};

const MAC_GLYPHS: Record<Modifier, string> = {
	ctrl: "⌃",
	alt: "⌥",
	shift: "⇧",
	meta: "⌘",
};

const OTHER_NAMES: Record<Modifier, string> = {
	ctrl: "Ctrl",
	alt: "Alt",
	shift: "Shift",
	meta: "Super",
};

const ARROWS: Record<string, string> = {
	ArrowUp: "↑",
	ArrowDown: "↓",
	ArrowLeft: "←",
	ArrowRight: "→",
};

const MAC_KEYS: Record<string, string> = {
	...ARROWS,
	Enter: "↵",
	Backspace: "⌫",
	Delete: "⌦",
	Escape: "Esc",
	" ": "Space",
	PageUp: "Page Up",
	PageDown: "Page Down",
};

const OTHER_KEYS: Record<string, string> = {
	...ARROWS,
	Escape: "Esc",
	" ": "Space",
	PageUp: "Page Up",
	PageDown: "Page Down",
};

const keyOf = (name: string): string => {
	if (name === "Space") return " ";
	return name.length === 1 ? name.toLowerCase() : name;
};

export const platformOf = (navigatorPlatform: string): Platform =>
	/Mac|iP(hone|[oa]d)/.test(navigatorPlatform) ? "mac" : "other";

export const parseShortcut = (keys: string): Shortcut => {
	const parts = keys.split(/-(?!$)/);
	const shortcut: Shortcut = {
		key: keyOf(parts.at(-1) ?? ""),
		mod: false,
		ctrl: false,
		alt: false,
		shift: false,
		meta: false,
	};
	for (const part of parts.slice(0, -1)) {
		const modifier = ALIASES[part.toLowerCase()];
		if (!modifier) throw new Error(`Unknown modifier "${part}" in "${keys}"`);
		shortcut[modifier] = true;
	}
	return shortcut;
};

export const resolveShortcut = (keys: string, platform: Platform): ResolvedShortcut => {
	const { mod, ...shortcut } = parseShortcut(keys);
	return {
		...shortcut,
		meta: shortcut.meta || (mod && platform === "mac"),
		ctrl: shortcut.ctrl || (mod && platform !== "mac"),
	};
};

const heldModifiers = (shortcut: ResolvedShortcut): Modifier[] =>
	ORDER.filter((modifier) => shortcut[modifier]);

export const normalizeShortcut = (keys: string, platform: Platform): string => {
	const shortcut = resolveShortcut(keys, platform);
	return [
		...heldModifiers(shortcut).map((modifier) => CANONICAL[modifier]),
		shortcut.key === " " ? "Space" : shortcut.key,
	].join("-");
};

const keyLabel = (key: string, platform: Platform): string =>
	(platform === "mac" ? MAC_KEYS : OTHER_KEYS)[key] ?? (key.length === 1 ? key.toUpperCase() : key);

export const formatShortcut = (keys: string, platform: Platform = "mac"): string => {
	const shortcut = resolveShortcut(keys, platform);
	const modifiers = heldModifiers(shortcut);
	const key = keyLabel(shortcut.key, platform);
	if (platform === "mac") return modifiers.map((modifier) => MAC_GLYPHS[modifier]).join("") + key;
	return [...modifiers.map((modifier) => OTHER_NAMES[modifier]), key].join("+");
};

const ARIA_MODIFIERS: Record<Modifier, string> = {
	ctrl: "Control",
	alt: "Alt",
	shift: "Shift",
	meta: "Meta",
};

const ariaKey = (key: string): string => {
	if (key === " ") return "Space";
	return key.length === 1 ? key.toUpperCase() : key;
};

export const ariaShortcut = (keys: string, platform: Platform = "mac"): string => {
	const shortcut = resolveShortcut(keys, platform);
	return [
		...heldModifiers(shortcut).map((modifier) => ARIA_MODIFIERS[modifier]),
		ariaKey(shortcut.key),
	].join("+");
};
