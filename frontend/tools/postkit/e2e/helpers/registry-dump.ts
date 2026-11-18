import { registry } from "blog.hloth.dev-editor/src/commands/registry.ts";

export type RegistryRow = {
	id: string;
	label: string;
	keys: string[];
	nonMacKeys: string[];
	when: string[];
};

export const registryRows = (): RegistryRow[] =>
	registry.map(({ id, label, keys, nonMacKeys, when }) => ({
		id,
		label,
		keys,
		nonMacKeys: nonMacKeys ?? [],
		when: [...when],
	}));

if (import.meta.main) console.log(JSON.stringify(registryRows()));
