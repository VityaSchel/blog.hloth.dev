import type { CommandEntry } from "./types";
import type { EntryModule, EntryModules } from "./entry-modules";

export const isEntry = (value: unknown): value is CommandEntry =>
	typeof value === "object" &&
	value !== null &&
	"id" in value &&
	"keys" in value &&
	"when" in value;

export const entriesOf = (module: EntryModule): CommandEntry[] =>
	Object.values(module).flatMap((value) =>
		Array.isArray(value) ? value.filter(isEntry) : [],
	);

export const collectEntries = (modules: EntryModules): CommandEntry[] =>
	Object.keys(modules)
		.sort()
		.flatMap((file) => entriesOf(modules[file]));

export const lazyList = <Item>(load: () => Item[]): Item[] => {
	let loaded: Item[] | undefined;
	const items = () => (loaded ??= load());
	return new Proxy([] as Item[], {
		get: (_target, key) => Reflect.get(items(), key),
		set: (_target, key, value) => Reflect.set(items(), key, value),
		deleteProperty: (_target, key) => Reflect.deleteProperty(items(), key),
		has: (_target, key) => Reflect.has(items(), key),
		ownKeys: () => Reflect.ownKeys(items()),
		getOwnPropertyDescriptor: (_target, key) =>
			Reflect.getOwnPropertyDescriptor(items(), key),
	});
};
