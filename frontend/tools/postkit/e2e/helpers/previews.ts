import { cp } from "node:fs/promises";
import path from "node:path";
import { fixturesRoot } from "./paths";

export const previewFixtures = path.join(fixturesRoot, "previews");

export const copyPreviews = (content: string) =>
	cp(previewFixtures, path.join(content, "previews"), { recursive: true });
