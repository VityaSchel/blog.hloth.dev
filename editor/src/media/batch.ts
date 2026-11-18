import { toast } from "svelte-sonner";
import { TOASTER } from "../save/indicator.svelte";
import ToastText from "./ToastText.svelte";
import { batchSummary, type Settled } from "./batch-summary";
import { keepCardsClear } from "./toast-room";

const revealUpload = (id: string) => {
	const card = document.querySelector<HTMLElement>(
		`[data-upload-slot="${CSS.escape(id)}"]`,
	);
	card?.scrollIntoView({ block: "center", behavior: "instant" });
	card?.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
};

export const summarizeBatch = (
	members: Settled[],
	retry: (id: string) => void = () => undefined,
) => {
	const summary = batchSummary(members);
	if (!summary) return;
	if (summary.kind === "success")
		return void toast.success(summary.title, { toasterId: TOASTER });
	const { upload } = summary;
	toast.error(summary.title, {
		toasterId: TOASTER,
		description: ToastText,
		componentProps: { text: summary.description, name: summary.name },
		duration: 10_000,
		...(upload
			? {
					action: {
						label: summary.retry ? "Retry" : "Show",
						onClick: () => {
							if (summary.retry) retry(upload);
							revealUpload(upload);
						},
					},
				}
			: {}),
	});
	keepCardsClear();
};
