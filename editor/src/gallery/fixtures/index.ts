import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createBaseline } from "../../mdx-doc/serialize";
import { readFrontmatter } from "../../mdx-doc/frontmatter";
import { sessionDoc } from "../../host/session";

const FIXTURE = /^[a-z][a-z0-9-]*$/;

export const fixtureFile = (name: string) => {
	if (!FIXTURE.test(name)) throw new Error(`bad fixture name: ${name}`);
	return fileURLToPath(new URL(`./${name}.mdx`, import.meta.url));
};

export const loadFixture = async (name: string) => {
	const source = await readFile(fixtureFile(name), "utf8");
	const baseline = createBaseline(source);
	const frontmatter = baseline.frontmatter?.raw ?? null;
	return {
		source,
		doc: sessionDoc(baseline).toJSON(),
		frontmatter,
		fields: frontmatter ? readFrontmatter(frontmatter) : {},
	};
};
