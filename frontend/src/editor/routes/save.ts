import type { APIRoute } from "astro";
import { saveSteps } from "blog.hloth.dev-editor/src/host/session";
import type { SavePayload, SaveResult } from "blog.hloth.dev-editor/src/api";

export const prerender = false;

const statusCode = (status: SaveResult["status"]) =>
	status === "saved" ? 200 : status === "invalid" ? 400 : 409;

export const POST: APIRoute = async ({ request }) => {
	const { slug, ...save } = (await request.json()) as SavePayload;
	if (!slug || !Array.isArray(save.steps) || typeof save.version !== "number")
		return Response.json(
			{ status: "invalid", message: "malformed save" },
			{ status: 400 },
		);
	const result = await saveSteps(slug, save);
	return Response.json(result, { status: statusCode(result.status) });
};
