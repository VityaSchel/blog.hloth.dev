import { e2ePort } from "./paths";

export type ResetResult = {
	revision: string;
	changed: boolean;
	overwritten: boolean;
	waitedMs: number;
	retouches: number;
};

const ATTEMPTS = 3;

const resetUrl = () => `http://127.0.0.1:${e2ePort()}/_editor/e2e/reset`;

const post = async (slug: string, source?: string) => {
	const response = await fetch(resetUrl(), {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify({ slug, source }),
	});
	if (!response.ok)
		throw new Error(
			`e2e reset of ${slug} failed: HTTP ${response.status} ${await response.text()}`,
		);
	return (await response.json()) as ResetResult;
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
		if (!result.overwritten) return result;
		if (attempt === ATTEMPTS)
			throw new Error(
				`e2e reset of ${slug}: an open editor kept overwriting the reset`,
			);
	}
};

export const syncContent = (slug: string) => resetPost(slug);
