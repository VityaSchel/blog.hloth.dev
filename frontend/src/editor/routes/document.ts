import type { APIRoute } from "astro";
import {
	getSession,
	sessionState,
} from "blog.hloth.dev-editor/src/host/session";

export const prerender = false;

export const GET: APIRoute = async ({ url }) => {
	const slug = url.searchParams.get("slug");
	if (!slug) return new Response("slug required", { status: 400 });
	return Response.json(sessionState(await getSession(slug)));
};
