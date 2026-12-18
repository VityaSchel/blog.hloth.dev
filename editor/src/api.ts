import type { JsxAttribute } from "./mdx-doc/attributes";

export type SaveRequest = {
	version: number;
	steps: unknown[];
	hash: string;
	saveId: string;
	client?: string;
	uploads?: string[];
};

export type SavePayload = SaveRequest & { slug: string };

export type SaveResult =
	| { status: "saved"; version: number }
	| { status: "conflict"; version: number }
	| { status: "diverged"; version: number }
	| { status: "invalid"; message: string };

export type MediaResult =
	| {
			status: "ok";
			files: string[];
			identifiers: string[];
			hdr?: { headroom: number };
	  }
	| { status: "error"; message: string }
	| { status: "no-file" };

export type RenderRequest = {
	name: string;
	attributes: JsxAttribute[];
	children?: string;
};

export type RenderItem = RenderRequest & { key: string };

export type RenderPayload = { slug: string; items: RenderItem[] };

export type RenderOutcome =
	| { status: "ok"; html: string; preview?: "missing" }
	| { status: "error"; message: string }
	| { status: "unknown-component"; name: string };

export type RenderResult = { results: Record<string, RenderOutcome> };

export type PreviewPayload = { name: "Embed" | "RichLink"; url: string };

export type PreviewResult =
	| { status: "present" | "fetched" | "none" }
	| { status: "failed" | "invalid"; message: string };

export type HighlightBlock = { key: string; code: string; lang: string | null };

export type HighlightToken = { from: number; to: number; style: string };

export type HighlightPayload = { blocks: HighlightBlock[] };

export type HighlightResult = {
	key: string;
	pre: string;
	tokens: HighlightToken[];
};

export type HighlightResults = { results: HighlightResult[] };

export type DocumentResult = {
	doc: unknown;
	frontmatter: string | null;
	version: number;
	hash: string;
};

export type WatchMessage = { origin: "self" | "peer" | "external" };

export type FrontmatterPayload = {
	slug?: string;
	raw?: string;
	client?: string;
};

export type FrontmatterResult = { status: "saved" };
