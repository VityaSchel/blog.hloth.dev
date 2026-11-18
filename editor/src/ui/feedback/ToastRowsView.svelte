<script lang="ts">
	import { onMount } from "svelte";
	import StatusBar from "../StatusBar.svelte";
	import EditorToaster from "./EditorToaster.svelte";
	import ErrorDetailsDialog from "./ErrorDetailsDialog.svelte";
	import { dismissAllToasts, toasts } from "../../feedback/toasts";
	import { frozenClock, useFeedbackClock } from "../../feedback/clock.svelte";
	import { errorCause } from "../../media/error-causes";

	type Props = { rows?: string[]; pill?: string };
	const { rows = [], pill = "Saved" }: Props = $props();

	const GALLERY_TIME = Date.parse("2026-01-15T10:00:00Z");
	const NAME = "IMG_4512.heic";
	const LONG_NAME =
		"2026-10-14 Lisbon trip, sunset over the river Tagus from the Miradouro (3).heic";
	const LOG = `postkit: hdr-pair probe exited 1
/var/folders/gg/nqnk92m139525f19b5l2b1qr0000gn/T/postkit-upload-7f3a/${NAME}: cannot decode: unsupported HEVC profile
	at probe (tools/postkit/media/hdr/probe.ts:41)`;
	const unreadable = (name: string) =>
		errorCause(
			{ message: "macOS couldn't decode the file", detail: LOG },
			name,
		);
	const unreachable = errorCause({ message: "", http: 500 }, NAME);
	const noop = () => undefined;

	const SAMPLES: Record<string, () => void> = {
		"save-retrying": () => toasts.saveRetrying(LOG),
		"save-offline": () => toasts.saveOffline(),
		"header-save-failed": () => toasts.headerSaveFailed(),
		"upload-added": () =>
			toasts.uploadAdded({ batch: "a", name: NAME, show: noop }),
		"uploads-added": () =>
			toasts.uploadsAdded({ batch: "b", count: 3, show: noop }),
		"upload-failed": () =>
			toasts.uploadFailed({
				batch: "c",
				cause: unreadable(NAME),
				show: noop,
				log: LOG,
			}),
		"upload-failed-retry": () =>
			toasts.uploadFailed({
				batch: "d",
				cause: unreachable,
				retry: noop,
				show: noop,
				log: LOG,
			}),
		"upload-failed-long-name": () =>
			toasts.uploadFailed({
				batch: "e",
				cause: unreadable(LONG_NAME),
				show: noop,
				log: LOG,
			}),
		"uploads-progress": () =>
			toasts.uploadsProgress({
				batch: "f",
				current: 1,
				total: 3,
				stage: "Converting to AVIF",
				fraction: 0.4,
				show: noop,
				cancelAll: noop,
			}),
	};

	let emitted = $state(false);

	onMount(() => {
		const restore = useFeedbackClock(frozenClock(GALLERY_TIME));
		dismissAllToasts();
		let frame = 0;
		const emit = () => {
			if (document.querySelector("[data-sonner-toast]")) {
				frame = requestAnimationFrame(emit);
				return;
			}
			for (const name of rows) SAMPLES[name]?.();
			emitted = true;
		};
		frame = requestAnimationFrame(emit);
		return () => {
			cancelAnimationFrame(frame);
			dismissAllToasts();
			restore();
		};
	});
</script>

<div class="h-px w-px" data-toast-rows={emitted ? "shown" : "waiting"}></div>
<EditorToaster />
<ErrorDetailsDialog />
<StatusBar
	label={pill}
	visible
	quiet={pill === "Saved"}
	external={false}
	onload={noop}
	onkeep={noop}
/>
