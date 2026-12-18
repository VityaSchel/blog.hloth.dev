import { keydownHandler } from "prosemirror-keymap";
import { Plugin, type Command } from "prosemirror-state";
import { codeFromKey, keyOfCode } from "../commands/key-codes";

const hasPhysicalCode = (event: KeyboardEvent) =>
	event.code !== "" && event.code !== "Unidentified";

export const restoredKey = (event: KeyboardEvent): KeyboardEvent | null => {
	if (hasPhysicalCode(event)) return null;
	if (!event.metaKey && !event.ctrlKey && !event.altKey) return null;
	const code = codeFromKey(event.key);
	const key = code === undefined ? undefined : keyOfCode(code);
	if (code === undefined || key === undefined) return null;
	const letter = /^[a-z]$/.test(key);
	const replaced: Record<PropertyKey, unknown> = {
		key: letter && event.shiftKey ? key.toUpperCase() : key,
		code,
		keyCode: /^[a-z\d]$/.test(key) ? key.toUpperCase().charCodeAt(0) : 0,
	};
	return new Proxy(event, {
		get: (target, property) => {
			if (property in replaced) return replaced[property];
			const value = Reflect.get(target, property, target);
			return typeof value === "function" ? value.bind(target) : value;
		},
	});
};

export const spoofedKeys = (bindings: Record<string, Command>) => {
	const handle = keydownHandler(bindings);
	return new Plugin({
		props: {
			handleKeyDown: (view, event) => {
				const restored = restoredKey(event);
				return restored !== null && handle(view, restored);
			},
		},
	});
};
