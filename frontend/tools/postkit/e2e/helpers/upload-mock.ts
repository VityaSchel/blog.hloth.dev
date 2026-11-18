import type { Page, Route } from "@playwright/test";
import type {
	JobStatus,
	UploadResponse,
} from "blog.hloth.dev-editor/src/media/protocol";

type Pending = {
	resolve: (body: UploadResponse) => Promise<void>;
	name: string;
};

const MEDIA = "/_editor/media";

const fileNameOf = (route: Route) =>
	/filename="([^"]+)"/.exec(
		route.request().postDataBuffer()?.toString("latin1") ?? "",
	)?.[1] ?? "?";

export const mockMedia = async (page: Page) => {
	let status: JobStatus | null = null;
	const pending: Pending[] = [];
	const deleted: string[] = [];
	await page.route(
		(url) => url.pathname === MEDIA,
		async (route) => {
			const method = route.request().method();
			if (method === "DELETE") {
				deleted.push(route.request().url());
				if (status)
					status = {
						...status,
						phase: "canceled",
						revision: status.revision + 1,
					};
				return route.fulfill({ json: { canceled: true } });
			}
			if (method === "GET") {
				const after = Number(
					new URL(route.request().url()).searchParams.get("after"),
				);
				for (
					let wait = 0;
					wait < 20 && (status?.revision ?? -1) <= after;
					wait++
				)
					await new Promise((resolve) => setTimeout(resolve, 50));
				return route
					.fulfill(
						status
							? { json: status }
							: { status: 404, json: { status: "unknown" } },
					)
					.catch(() => undefined);
			}
			await new Promise<void>((settled) =>
				pending.push({
					name: fileNameOf(route),
					resolve: (body) => {
						const fulfilled = route
							.fulfill({
								json: body,
								status: body.status === "ok" ? 200 : 422,
							})
							.catch(() => undefined);
						void fulfilled.then(settled);
						return fulfilled;
					},
				}),
			);
		},
	);
	return {
		set: (next: Omit<JobStatus, "id" | "revision">) => {
			status = { ...next, id: "mock", revision: (status?.revision ?? 0) + 1 };
		},
		pending: () => pending.map((entry) => entry.name),
		respond: (body: UploadResponse) =>
			pending.shift()?.resolve(body) ?? Promise.resolve(),
		deleted,
	};
};

export const converting = (
	route: "still" | "hdr" | "video",
	done: number,
	total: number,
): Omit<JobStatus, "id" | "revision"> => ({
	phase: "converting",
	ahead: 0,
	progress: { phase: "converting", route, done, total, step: "" },
});

export const ok = (stem: string): UploadResponse => ({
	status: "ok",
	files: [`${stem}.avif`],
	identifiers: ["banner"],
});
