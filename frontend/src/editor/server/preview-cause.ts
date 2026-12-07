import { REQUEST_TIMEOUT_MS } from "$lib/embed/preview-fetch";

type Explain = (match: RegExpExecArray, host: string) => string;

const CAUSES: [RegExp, Explain][] = [
	[/answered (\d{3})/, (match) => `The site answered ${match[1]}.`],
	[
		/TimeoutError|timed out|aborted/i,
		() => `The site took longer than ${REQUEST_TIMEOUT_MS / 1000} s to answer.`,
	],
	[
		/is over (\d+) bytes/,
		(match) => `The page is larger than ${Number(match[1]) / 1_000_000} MB.`,
	],
	[/is not an HTML page/, () => "The link is not a web page."],
	[/is not a JPEG/, () => "Its image is not a JPEG, PNG, WebP, GIF or AVIF."],
	[/YouTube has no title/, () => "YouTube has no title for this video."],
	[/no thumbnail of/, () => "YouTube has no thumbnail for this video."],
	[
		/Spotify has no title/,
		() => "Spotify has no title or cover for this link.",
	],
	[/offline/i, () => "Previews are offline in this test run."],
	[
		/ENOTFOUND|ECONNREFUSED|EAI_AGAIN|ConnectionRefused|FailedToOpenSocket|fetch failed|Unable to connect/i,
		(_, host) => `Couldn't reach ${host}. Check the connection.`,
	],
];

const describe = (error: unknown) => {
	if (!(error instanceof Error)) return String(error);
	const code = (error as { code?: unknown }).code;
	return `${error.name}: ${error.message}${typeof code === "string" ? ` (${code})` : ""}`;
};

export const previewCause = (error: unknown, url: string) => {
	const text = describe(error);
	const host = new URL(url).hostname;
	for (const [pattern, explain] of CAUSES) {
		const match = pattern.exec(text);
		if (match) return explain(match, host);
	}
	return text;
};
