import {
	expect,
	test,
	type Locator,
	type Page,
	type Request,
} from "@playwright/test";

const LOAD_TIMEOUT_MS = 45_000;
const MOUNT_TIMEOUT_MS = 40_000;
const LOAD_EVENT_GRACE_MS = 10_000;
const RELOAD_BUDGET_MS = 60_000;
const DEV_MODULE = /^\/(@fs|@id|@vite|src|node_modules)\//;

const droppedModule = (request: Request) =>
	request.resourceType() === "script" &&
	DEV_MODULE.test(new URL(request.url()).pathname);

const overlayMessage = (page: Page) =>
	page.evaluate(
		() =>
			document
				.querySelector("vite-error-overlay")
				?.shadowRoot?.querySelector(".message")?.textContent ?? null,
	);

const dismissOverlays = () =>
	new MutationObserver(() => {
		for (const overlay of Array.from(
			document.querySelectorAll("vite-error-overlay"),
		)) {
			console.error(
				"[vite overlay]",
				overlay.shadowRoot?.textContent?.trim().slice(0, 400),
			);
			overlay.remove();
		}
	}).observe(document, { childList: true, subtree: true });

const mounted = (ready: Locator) => ready.isVisible().catch(() => false);

const allowReload = () => {
	try {
		test.info().setTimeout(test.info().timeout + RELOAD_BUDGET_MS);
	} catch {
		return;
	}
};

const settleLoadEvent = (page: Page) =>
	page
		.waitForLoadState("load", { timeout: LOAD_EVENT_GRACE_MS })
		.catch(() =>
			console.warn(
				`[e2e] ${new URL(page.url()).pathname} mounted; its load event still waits on a stalled request`,
			),
		);

const SUPERSEDED = /NS_BINDING_ABORTED|ERR_ABORTED/;

const reloadOnce = async (page: Page) => {
	try {
		await page.reload({ waitUntil: "commit", timeout: LOAD_TIMEOUT_MS });
	} catch (error) {
		if (!SUPERSEDED.test(String(error))) throw error;
		await page.waitForLoadState("domcontentloaded", {
			timeout: LOAD_TIMEOUT_MS,
		});
	}
};

const gotoReloadingDroppedModules = async (
	page: Page,
	url: string,
	ready: Locator,
) => {
	const dropped: string[] = [];
	const onFailed = (request: Request) => {
		if (droppedModule(request))
			dropped.push(`${request.url()} ${request.failure()?.errorText ?? ""}`);
	};
	page.on("requestfailed", onFailed);
	try {
		await page.goto(url, { waitUntil: "commit", timeout: LOAD_TIMEOUT_MS });
		await expect
			.poll(async () => dropped.length > 0 || (await mounted(ready)), {
				timeout: MOUNT_TIMEOUT_MS,
			})
			.toBe(true)
			.catch(() => undefined);
		if (await mounted(ready)) return false;
		const cause = dropped.length
			? `the dev server dropped ${dropped[0]}`
			: `the editor did not mount within ${MOUNT_TIMEOUT_MS / 1000} s`;
		console.warn(`[e2e] ${cause}; reloading once`);
		allowReload();
		page.off("requestfailed", onFailed);
		await reloadOnce(page);
		return true;
	} finally {
		page.off("requestfailed", onFailed);
	}
};

export const loadEditorPage = async (
	page: Page,
	url: string,
	ready: Locator,
) => {
	await page.addInitScript(dismissOverlays);
	const reloaded = await gotoReloadingDroppedModules(page, url, ready);
	const overlay = await overlayMessage(page);
	if (overlay) throw new Error(`vite error overlay: ${overlay}`);
	await expect(ready).toBeVisible({
		timeout: reloaded ? LOAD_TIMEOUT_MS : 1_000,
	});
	await settleLoadEvent(page);
};
