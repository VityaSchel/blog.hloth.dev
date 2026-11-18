import { test } from "@playwright/test";
import { e2ePort } from "./paths";

export type ResetResult = {
	revision: string;
	changed: boolean;
	overwritten: boolean;
	waitedMs: number;
	retouches: number;
	staleModules?: number;
};

const ATTEMPTS = 3;
const SYNC_ATTEMPTS = 4;

const allowAnotherWait = () => {
	try {
		test.info().setTimeout(test.info().timeout + 35_000);
	} catch {
		return;
	}
};

const resetUrl = () => `http://127.0.0.1:${e2ePort()}/_editor/e2e/reset`;

const post = async (slug: string, source?: string) => {
	for (let attempt = 1; ; attempt += 1) {
		const response = await fetch(resetUrl(), {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ slug, source }),
		});
		if (response.ok) return (await response.json()) as ResetResult;
		const detail = await response.text();
		if (response.status === 504 && attempt < SYNC_ATTEMPTS) {
			allowAnotherWait();
			console.warn(
				`[e2e] reset of ${slug}: content store still behind, asking again (${attempt} of ${SYNC_ATTEMPTS})`,
			);
			continue;
		}
		throw new Error(
			`e2e reset of ${slug} failed: HTTP ${response.status} ${detail}`,
		);
	}
};

export const resetPost = async (
	slug: string,
	source?: string,
): Promise<ResetResult> => {
	for (let attempt = 1; ; attempt += 1) {
		const result = await post(slug, source);
		if (result.retouches)
			console.warn(
				`[e2e] reset of ${slug}: content store lagged, rewrote the file ${result.retouches}x`,
			);
		if (result.staleModules)
			console.warn(
				`[e2e] reset of ${slug}: the post's compiled module was behind the file; invalidated it`,
			);
		if (!result.overwritten) return result;
		if (attempt === ATTEMPTS)
			throw new Error(
				`e2e reset of ${slug}: an open editor kept overwriting the reset`,
			);
	}
};

export const syncContent = (slug: string) => resetPost(slug);
