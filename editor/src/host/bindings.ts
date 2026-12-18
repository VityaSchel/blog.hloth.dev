import { getSession } from "./session";

const SPECIFIER = /from\s+"([^"]+)"/;

export const importBindings = async (
	slug: string,
): Promise<Map<string, string>> => {
	const { declarations } = await getSession(slug);
	const bindings = new Map<string, string>();
	for (const [identifier, statement] of declarations.imports) {
		const specifier = SPECIFIER.exec(statement)?.[1];
		if (specifier) bindings.set(identifier, specifier);
	}
	return bindings;
};
