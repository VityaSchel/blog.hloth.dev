export type EntryModule = Record<string, unknown>;

export type EntryModules = Record<string, EntryModule>;

const bundled = (): EntryModules =>
	import.meta.glob<EntryModule>("./entries/*.ts", { eager: true });

const scanned = (): EntryModules => {
	const folder = `${import.meta.dir}/entries/`;
	const names = [...new Bun.Glob("*.ts").scanSync(folder)]
		.filter((name) => !name.endsWith(".d.ts"))
		.sort();
	return Object.fromEntries(
		names.map((name) => [
			`./entries/${name}`,
			import.meta.require(`${folder}${name}`) as EntryModule,
		]),
	);
};

const underVite = () => typeof import.meta.env?.DEV === "boolean";

export const entryModules = (): EntryModules =>
	underVite() ? bundled() : scanned();
