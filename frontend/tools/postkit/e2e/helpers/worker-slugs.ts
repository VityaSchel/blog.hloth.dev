import { isolated, scopeSlug } from "./paths";
import { writeSeedPosts } from "./server";

export const workerSlug = (index: number, fixture = "e2e") =>
	scopeSlug(`drafts/${fixture}`, index);

export const probeEnabled = () => process.env.E2E_PROBE === "1";

export const workerFixturesNeeded = () => probeEnabled() || isolated();

export const writeWorkerFixtures = async (workers: number) => {
	for (let index = 0; index < workers; index++)
		await writeSeedPosts((slug) => scopeSlug(slug, index));
};
