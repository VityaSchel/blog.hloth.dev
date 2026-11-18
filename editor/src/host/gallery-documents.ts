import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const GALLERY_SLUG = /^drafts\/gallery-([a-z][a-z0-9-]*)$/;

const fixtures = fileURLToPath(
	new URL("../gallery/fixtures/", import.meta.url),
);

export const galleryAssets = fileURLToPath(
	new URL(
		"../../../frontend/tools/postkit/e2e/fixtures/real-post/",
		import.meta.url,
	),
);

export const galleryFixture = (
	slug: string,
	env: NodeJS.ProcessEnv = process.env,
): string | null => {
	if (env.POSTKIT_E2E === "1") return null;
	const name = GALLERY_SLUG.exec(slug)?.[1];
	if (!name) return null;
	const file = path.join(fixtures, `${name}.mdx`);
	return existsSync(file) ? file : null;
};
