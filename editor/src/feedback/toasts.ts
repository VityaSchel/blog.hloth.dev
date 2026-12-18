import { toast } from "svelte-sonner";
import type { Component } from "svelte";
import ToastActions from "../ui/feedback/ToastActions.svelte";
import ToastProgress from "../ui/feedback/ToastProgress.svelte";
import { openDetails } from "./details.svelte";
import {
	createToasts,
	TOASTER,
	type ToastAction,
	type ToastRow,
} from "./toast-catalog";

type Mount = (anchor: unknown, props: Record<string, unknown>) => unknown;

const bindActions = (id: string, actions: ToastAction[]) => {
	const buttons = actions.map(({ label, run, keep }) => ({
		label,
		run: () => {
			run();
			if (!keep) toast.dismiss(id);
		},
	}));
	const mount = ToastActions as unknown as Mount;
	return ((anchor, props) =>
		mount(anchor, {
			...props,
			actions: buttons,
		})) as Mount as unknown as Component;
};

const content = (row: ToastRow) =>
	row.progress === undefined
		? { description: row.description }
		: {
				description: ToastProgress,
				componentProps: { text: row.description, value: row.progress },
			};

const sonnerSink = {
	show: (row: ToastRow) => {
		const options = {
			id: row.id,
			toasterId: TOASTER,
			duration: row.duration,
			action: row.actions.length ? bindActions(row.id, row.actions) : undefined,
			...content(row),
		};
		if (row.kind === "loading") toast.loading(row.title, options);
		else toast[row.kind](row.title, options);
	},
	dismiss: (id: string) => void toast.dismiss(id),
};

export const toasts = createToasts(sonnerSink, openDetails);

export const dismissAllToasts = () => void toast.dismiss();

export const {
	uploadAdded,
	uploadsAdded,
	uploadFailed,
	uploadsProgress,
	uploadSettled,
	saveRetrying,
	saveOffline,
	saveRecovered,
	headerSaveFailed,
	headerSaved,
} = toasts;

export { TOASTER };
