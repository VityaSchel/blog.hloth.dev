export type HmrPayload = {
	type: string;
	path?: string;
	event?: string;
	data?: unknown;
};

type ReloadContext = {
	dataStoreInvalidatedAt: number | undefined;
	pendingContentUntil: number;
	now: number;
};

type Invalidated = {
	lastHMRTimestamp: number;
	lastInvalidationTimestamp: number;
};

const INVALIDATION_WINDOW_MS = 1500;
export const PENDING_WINDOW_MS = 5000;
export const CONTENT_CHANGED_EVENT = "postkit:content-changed";

export const isContentPath = (root: string, file: string): boolean =>
	file.startsWith(`${root}/src/content/`) ||
	/\/\.astro\/(data-store\.json|content-[a-z-]+\.mjs)$/.test(file);

export const invalidatedAt = (module: Invalidated | undefined) =>
	module && Math.max(module.lastHMRTimestamp, module.lastInvalidationTimestamp);

const isContentDriven = ({
	dataStoreInvalidatedAt,
	pendingContentUntil,
	now,
}: ReloadContext): boolean =>
	(dataStoreInvalidatedAt !== undefined &&
		now - dataStoreInvalidatedAt < INVALIDATION_WINDOW_MS) ||
	now < pendingContentUntil;

export const classifyReload = (
	payload: HmrPayload,
	context: ReloadContext,
): HmrPayload => {
	if (payload.type !== "full-reload" || !isContentDriven(context))
		return payload;
	return {
		type: "custom",
		event: CONTENT_CHANGED_EVENT,
		data: { path: payload.path ?? null },
	};
};
