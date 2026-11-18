import type { SavePayload, SaveResult } from "../api";

export const UPLOAD_META = "postkit-upload";

export const clientId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export type SaveResponse =
	| SaveResult
	| { status: "unreachable"; message: string };

const KEEPALIVE_LIMIT_BYTES = 60_000;

const encode = (payload: SavePayload) => JSON.stringify(payload);

export const postSave = async (payload: SavePayload): Promise<SaveResponse> => {
	const body = encode(payload);
	try {
		const response = await fetch("/_editor/save", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body,
			keepalive: body.length < KEEPALIVE_LIMIT_BYTES,
		});
		return (await response.json()) as SaveResponse;
	} catch (error) {
		return { status: "unreachable", message: String(error) };
	}
};

export const beaconSave = (payload: SavePayload): boolean =>
	navigator.sendBeacon(
		"/_editor/save",
		new Blob([encode(payload)], { type: "application/json" }),
	);

export const newSaveId = () =>
	`${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
