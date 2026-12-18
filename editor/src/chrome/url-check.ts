const SCHEMES = new Set(["https:", "http:"]);

export const parseLink = (text: string): string | null => {
	const trimmed = text.trim();
	if (!trimmed || /\s/.test(trimmed)) return null;
	let url: URL;
	try {
		url = new URL(trimmed);
	} catch {
		return null;
	}
	if (!SCHEMES.has(url.protocol)) return null;
	const host = url.hostname;
	if (host !== "localhost" && !/\.[a-z0-9-]{2,}$/i.test(host)) return null;
	return trimmed;
};

export const LINK_ERROR = "Enter a full link starting with https://";
