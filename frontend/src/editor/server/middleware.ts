import { defineMiddleware } from "astro:middleware";
import { stripDevToolbar } from "./dev-toolbar";
import { bufferPage } from "./page-body";

export const onRequest = defineMiddleware(async (context, next) => {
	const response = await next();
	if (!response.body) return response;
	if (!response.headers.get("content-type")?.includes("text/html"))
		return response;
	return bufferPage(
		response,
		context.url.pathname.startsWith("/editor") ? stripDevToolbar : undefined,
	);
});
