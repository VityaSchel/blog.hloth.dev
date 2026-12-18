import { readdirSync, statSync } from "node:fs";
import path from "node:path";
import { e2eResetRoute, editorRoutes } from "../../../src/editor/integration";

const E2E_ONLY = [e2eResetRoute.pattern];

export const e2eRoutesLeaked = () => {
	const leaks: string[] = [];
	for (const command of ["build", "preview"])
		for (const e2e of [false, true])
			for (const route of editorRoutes(command, e2e))
				leaks.push(
					`${command}${e2e ? " + POSTKIT_E2E" : ""}: ${route.pattern}`,
				);
	for (const route of editorRoutes("dev", false))
		if (E2E_ONLY.includes(route.pattern))
			leaks.push(`dev without POSTKIT_E2E: ${route.pattern}`);
	return leaks;
};

const walk = (directory: string): string[] =>
	readdirSync(directory).flatMap((entry) => {
		const full = path.join(directory, entry);
		return statSync(full).isDirectory() ? [full, ...walk(full)] : [full];
	});

export const editorPathsIn = (root: string) =>
	walk(root).filter((file) =>
		/^editor(\/|$)|(^|\/)_editor(\/|$)|e2e-reset/.test(
			path.relative(root, file),
		),
	);
