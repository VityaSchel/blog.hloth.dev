import type { Say, Urgency } from "./upload-voice";

const URGENCIES: Urgency[] = ["polite", "assertive"];

const regionOf = (urgency: Urgency) =>
	document.querySelector<HTMLElement>(`[data-upload-live="${urgency}"]`);

export const mountLiveRegions = (host: HTMLElement) => {
	const regions = URGENCIES.filter((urgency) => !regionOf(urgency)).map(
		(urgency) => {
			const region = document.createElement("div");
			region.className = "sr-only";
			region.setAttribute("aria-live", urgency);
			region.setAttribute("aria-atomic", "true");
			region.dataset.uploadLive = urgency;
			host.append(region);
			return region;
		},
	);
	return () => {
		for (const region of regions) region.remove();
	};
};

export const sayUpload: Say = (text, urgency) => {
	const region = regionOf(urgency);
	if (region) region.textContent = text;
};
