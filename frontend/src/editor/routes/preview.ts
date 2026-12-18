import type { APIRoute } from "astro";
import { previewTarget } from "blog.hloth.dev-editor/src/previews/targets";
import type {
	PreviewPayload,
	PreviewResult,
} from "blog.hloth.dev-editor/src/api";
import { ensurePreview } from "../server/preview-jobs";
import { previewNetwork } from "../server/preview-network";

export const prerender = false;

const refused: PreviewResult = {
	status: "invalid",
	message: "The site can't preview this link.",
};

export const POST: APIRoute = async ({ request }) => {
	const payload = (await request
		.json()
		.catch(() => null)) as Partial<PreviewPayload> | null;
	const target = previewTarget(payload?.name, payload?.url);
	if (!target) return Response.json(refused, { status: 400 });
	return Response.json(await ensurePreview(target, previewNetwork(request)));
};
