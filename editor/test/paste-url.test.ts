import { describe, expect, test } from "bun:test";
import { embedService } from "blog.hloth.dev-shared/src/embed-services";
import { pastedUrl } from "../src/chrome/paste-url";
import {
	belowWhat,
	pasteMessage,
	pasteRows,
	stepPaste,
} from "../src/chrome/paste-rows";

const YOUTUBE = "https://www.youtube.com/watch?v=SaXj8yW1Sps";

describe("clipboard text that is exactly one URL", () => {
	test.each([
		["https://example.org", "https://example.org"],
		["  https://example.org/a?b=1\n", "https://example.org/a?b=1"],
		["http://localhost:4321/x", "http://localhost:4321/x"],
		[YOUTUBE, YOUTUBE],
	])("%j is a URL", (text, url) => expect(pastedUrl(text)).toBe(url));

	test.each([
		"see https://example.org",
		"https://example.org and more",
		"https://a.org https://b.org",
		"https://a.org\nhttps://b.org",
		"ftp://example.org",
		"javascript:alert(1)",
		"mailto:hi@example.org",
		"example.org",
		"https://intranet",
		"",
	])("%j is not", (text) => expect(pastedUrl(text)).toBeNull());

	test("an empty clipboard is not", () =>
		expect(pastedUrl(undefined)).toBeNull());
});

describe("the site's own service detection decides Embed", () => {
	test.each([
		[YOUTUBE, "YouTube"],
		["https://youtu.be/SaXj8yW1Sps?si=share", "YouTube"],
		["https://www.youtube.com/shorts/SaXj8yW1Sps", "YouTube"],
		["https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC", "Spotify"],
		[
			"https://open.spotify.com/intl-de/album/4uLU6hMCjMI75M1A2tKUQC",
			"Spotify",
		],
		["https://x.com/hloth/status/1", "Twitter"],
	])("%s embeds as %s", (url, service) =>
		expect(embedService(url)).toBe(service),
	);

	test.each([
		"https://example.org",
		"https://www.youtube.com/@hloth",
		"https://www.youtube.com/watch?v=short",
		"https://open.spotify.com/user/hloth",
		"https://vimeo.com/1",
	])("%s does not embed", (url) => expect(embedService(url)).toBeNull());
});

describe("the menu rows", () => {
	test("a lone YouTube URL offers all three with what each makes", () => {
		const rows = pasteRows(YOUTUBE, ["link", "embed", "card"], null);
		expect(rows.map((row) => [row.label, row.description, row.verb])).toEqual([
			["Link", "Keep it in the text", "Keep link"],
			["Embed", "YouTube player", "Embed"],
			["Link card", "Preview card for youtube.com", "Make card"],
		]);
	});

	test("in a sentence the blocks say where they go", () => {
		const rows = pasteRows(
			YOUTUBE,
			["link", "embed", "card"],
			belowWhat("list"),
		);
		expect(rows.map((row) => row.description).slice(1)).toEqual([
			"YouTube player below the list",
			"Preview card below the list",
		]);
		expect(belowWhat("paragraph")).toBe("below the paragraph");
		expect(belowWhat("callout")).toBe("below the callout");
	});

	test("↓ and ↑ cycle through the rows and back to rest", () => {
		const choices = ["link", "embed", "card"] as const;
		const walk = (keys: ("next" | "previous")[]) =>
			keys.reduce<(typeof choices)[number] | null>(
				(active, key) => stepPaste([...choices], active, key),
				null,
			);
		expect(walk(["next"])).toBe("link");
		expect(walk(["next", "next"])).toBe("embed");
		expect(walk(["next", "previous"])).toBeNull();
		expect(walk(["previous"])).toBe("card");
		expect(walk(["next", "next", "next", "next"])).toBeNull();
		expect(walk(["previous", "previous", "previous", "previous"])).toBeNull();
	});

	test("the announcement names the other choices, then the highlighted row", () => {
		const rows = pasteRows("https://example.org", ["link", "card"], null);
		expect(pasteMessage(rows, null)).toBe(
			"Pasted a link. Press down arrow for Link card.",
		);
		expect(pasteMessage(rows, "card")).toBe("Link card, 2 of 2");
	});
});
