import type { APIRoute } from "astro";
import { setFrontmatter } from "blog.hloth.dev-editor/src/host/session";
import type {
	FrontmatterPayload,
	FrontmatterResult,
} from "blog.hloth.dev-editor/src/api";

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
	const { slug, raw, client } = (await request.json()) as FrontmatterPayload;
	if (!slug || typeof raw !== "string")
		return Response.json({ status: "invalid" }, { status: 400 });
	await setFrontmatter(slug, raw, client);
	return Response.json({ status: "saved" } satisfies FrontmatterResult);
};
