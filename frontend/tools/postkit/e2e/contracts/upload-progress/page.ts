import path from "node:path";
import { expect, type Page, type Route } from "@playwright/test";
import { frontendRoot } from "../../helpers/paths";
import { dropTransfer } from "../../helpers/media";
import { mockMedia } from "../../helpers/upload-mock";
import type { JobStatus } from "blog.hloth.dev-editor/src/media/protocol";

export const ANCHOR = "Anchor paragraph for uploads.";
export const CARD = "[data-upload-slot] [role=region]";
export const PNG = path.join(frontendRoot, "public/favicon-96x96.png");

export const card = (page: Page, name: string) =>
	page.getByRole("region", { name: `Upload ${name}` });

export const stage = (page: Page, name: string) =>
	card(page, name).locator("[data-upload-status]");

export const anchor = (page: Page) =>
	page.locator(".postkit-content > p", { hasText: ANCHOR }).first();

export const figures = (page: Page) =>
	page.locator('.postkit-content figure[data-component="Image"]');

export const toasts = (page: Page) =>
	page.locator("[data-sonner-toast]:not([data-removed=true])");

export const drop = async (page: Page, name: string) => {
	await anchor(page).evaluate((element) =>
		element.scrollIntoView({ block: "center", behavior: "instant" }),
	);
	await dropTransfer(page, anchor(page), PNG, name);
	await expect(card(page, name)).toBeVisible();
};

export const mocked = async (page: Page) => {
	const media = await mockMedia(page);
	media.set({ phase: "queued", ahead: 0, progress: null });
	return media;
};

export const startMocked = async (page: Page, name: string) => {
	const media = await mocked(page);
	await drop(page, name);
	return media;
};

export const isMedia = (url: URL) => url.pathname === "/_editor/media";

export const deadServer = async (page: Page) => {
	const held: Route[] = [];
	const hold = (route: Route) => void held.push(route);
	await page.route(isMedia, hold);
	return {
		held,
		revive: async () => {
			await page.unroute(isMedia, hold);
			for (const route of held.splice(0))
				await route.abort().catch(() => undefined);
		},
	};
};

const signal = () => {
	let fire = () => {};
	const fired = new Promise<void>((resolve) => (fire = resolve));
	return { fire, fired };
};

export const stoppableServer = async (
	page: Page,
	status: Omit<JobStatus, "id" | "revision">,
) => {
	const answer: JobStatus = { ...status, id: "stop", revision: 1 };
	const held: Route[] = [];
	const asked = signal();
	const released = signal();
	let stopped = false;
	const serve = async (route: Route) => {
		const request = route.request();
		if (stopped) return route.abort("connectionrefused");
		if (request.method() === "POST") return void held.push(route);
		if (request.method() === "DELETE")
			return route.fulfill({ json: { canceled: true } });
		const after = Number(new URL(request.url()).searchParams.get("after"));
		if (after >= answer.revision) return void held.push(route);
		asked.fire();
		await released.fired;
		return stopped
			? route.abort("connectionrefused")
			: route.fulfill({ json: answer });
	};
	await page.route(isMedia, serve);
	return {
		asked: asked.fired,
		answer: released.fire,
		stop: async () => {
			stopped = true;
			for (const route of held.splice(0))
				await route
					.abort(
						route.request().method() === "POST"
							? "connectionreset"
							: "connectionrefused",
					)
					.catch(() => undefined);
		},
		restart: () => page.unroute(isMedia, serve),
	};
};

export const pauseClock = async (page: Page) => {
	const now = await page.evaluate(() => Date.now());
	await page.clock.pauseAt(now + 1000);
};

export const holdDeletes = async (page: Page) => {
	const held: Route[] = [];
	await page.route(
		(url) => url.pathname === "/_editor/media",
		(route) =>
			route.request().method() === "DELETE"
				? void held.push(route)
				: route.fallback(),
	);
	return {
		held,
		release: async () => {
			for (const route of held.splice(0))
				await route.fallback().catch(() => undefined);
		},
	};
};

export const progressNow = (page: Page, name: string) =>
	card(page, name)
		.getByRole("progressbar")
		.getAttribute("aria-valuenow")
		.then(Number);

export const editorFocused = (page: Page) =>
	page.evaluate(() => {
		const active = document.activeElement;
		const selection = getSelection();
		return {
			inEditor: Boolean(active?.closest(".ProseMirror")),
			caretIn:
				selection?.anchorNode?.parentElement?.closest("p, h2")?.textContent ??
				"",
		};
	});
