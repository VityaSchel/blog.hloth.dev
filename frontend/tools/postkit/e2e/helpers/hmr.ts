import type { Page } from "@playwright/test";
import { CONTENT_CHANGED_EVENT } from "../../../../src/editor/server/reload-classifier";

const HMR_SOCKET = /\/\?token=/;

const isContentEvent = (message: string | Buffer) =>
	typeof message === "string" &&
	message.includes(`"event":${JSON.stringify(CONTENT_CHANGED_EVENT)}`);

const ignoring = new WeakSet<Page>();

export const ignoreContentReloads = async (page: Page) => {
	if (ignoring.has(page)) return;
	ignoring.add(page);
	await page.routeWebSocket(HMR_SOCKET, (socket) => {
		const server = socket.connectToServer();
		server.onMessage((message) => {
			if (!isContentEvent(message)) socket.send(message);
		});
		socket.onMessage((message) => server.send(message));
	});
};

export const watchContentEvents = (page: Page) => {
	let seen = 0;
	page.on("websocket", (socket) => {
		if (!HMR_SOCKET.test(socket.url())) return;
		socket.on("framereceived", ({ payload }) => {
			if (isContentEvent(payload)) seen += 1;
		});
	});
	return { seen: () => seen };
};
