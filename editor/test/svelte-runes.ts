import { plugin } from "bun";
import { readFileSync } from "node:fs";
import { compileModule } from "svelte/compiler";

const typescript = new Bun.Transpiler({ loader: "ts" });

plugin({
	name: "field-runes",
	setup(build) {
		build.onLoad(
			{ filter: /[\\/]inspector[\\/]fields[\\/][\w-]+\.svelte\.ts$/ },
			({ path: filename }) => ({
				contents: compileModule(
					typescript.transformSync(readFileSync(filename, "utf8")),
					{ filename, generate: "client" },
				).js.code,
				loader: "js",
			}),
		);
	},
});
