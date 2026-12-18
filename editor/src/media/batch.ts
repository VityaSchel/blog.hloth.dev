import {
	uploadAdded,
	uploadFailed,
	uploadsAdded,
	uploadSettled,
	uploadsProgress,
} from "../feedback/toasts";
import { errorCause } from "./error-causes";
import { failureLog } from "./card-view";
import { elementOffScreen, placeOffScreen, VISIBLE_PX } from "./off-screen";
import { landingElement, takeLanding, type Landing } from "./landing";
import { cardActionsOf } from "./card-actions";
import { fieldReveal } from "./field-uploads";
import { createProgressTracker } from "./batch-progress";
import {
	addedIds,
	batchToasts,
	type BatchToast,
	type Settled,
} from "./batch-summary";

const byData = (name: string, id: string) =>
	document.querySelector<HTMLElement>(`[data-${name}="${CSS.escape(id)}"]`);

const slotOf = (id: string) => byData("upload-slot", id);

const cardOf = (id: string) =>
	slotOf(id)?.querySelector<HTMLElement>("[role=region]") ?? null;

export const cardOffScreen = (id: string) =>
	placeOffScreen(cardOf(id) ?? byData("upload-field", id));

const revealCard = (id: string) => {
	const slot = slotOf(id);
	if (!slot) return fieldReveal(id);
	return () => {
		slot.scrollIntoView({ block: "center", behavior: "instant" });
		cardOf(id)?.focus({ preventScroll: true });
	};
};

const revealLanding = (landing: Landing) => () => {
	const element = landingElement(landing);
	if (!element) return;
	landing.view.focus();
	element.scrollIntoView({ block: "center", behavior: "instant" });
};

const landedOffScreen = (landing: Landing | undefined) => {
	const element = landing && landingElement(landing);
	return Boolean(element && elementOffScreen(element));
};

let observer: IntersectionObserver | undefined;
const watched = new Map<string, Element>();

const progress = createProgressTracker({
	offScreen: cardOffScreen,
	observe: (id) => {
		const card = cardOf(id);
		if (!card || watched.get(id) === card) return;
		if (typeof IntersectionObserver === "undefined") return;
		observer ??= new IntersectionObserver(() => progress.refresh(), {
			rootMargin: `-${VISIBLE_PX}px 0px`,
		});
		observer.observe(card);
		watched.set(id, card);
	},
	release: (id) => {
		const card = watched.get(id);
		if (card) observer?.unobserve(card);
		watched.delete(id);
	},
	show: (batch, line) =>
		uploadsProgress({
			batch,
			...line,
			show: () => {
				const [first] = progress.working(batch);
				if (first) revealCard(first)?.();
			},
			cancelAll: () => {
				for (const id of progress.working(batch)) {
					const slot = slotOf(id);
					if (slot) cardActionsOf(slot)?.remove();
				}
			},
		}),
	dismiss: uploadSettled,
	schedule: (run) =>
		typeof requestAnimationFrame === "function"
			? void requestAnimationFrame(run)
			: queueMicrotask(run),
});

export const trackBatch = progress.change;

const failureId = (batch: string, id: string) => `${batch}:${id}`;

export const dismissFailure = (batch: string, id: string) =>
	uploadSettled(failureId(batch, id));

const raise = (
	batch: string,
	toast: BatchToast,
	landing: Landing | undefined,
	retry: (id: string) => void,
) => {
	if (toast.kind === "failed") {
		const { id, name, state } = toast.member;
		uploadFailed({
			batch: failureId(batch, id),
			cause: errorCause(state, name),
			retry: () => retry(id),
			show: revealCard(id),
			log: failureLog(state),
		});
		return false;
	}
	const show = landing && revealLanding(landing);
	const { count, name, noun } = toast;
	if (count === 1) uploadAdded({ batch, name, noun, show });
	else uploadsAdded({ batch, count, noun, show });
	return true;
};

export const summarizeBatch = (
	batch: string,
	members: Settled[],
	retry: (id: string) => void = () => undefined,
) => {
	const showing = progress.end(batch);
	const landings = addedIds(members).flatMap((id) => takeLanding(id) ?? []);
	const landing = landings.at(-1);
	const toasts = batchToasts(members, {
		landedOffScreen: () => landedOffScreen(landing),
		cardOffScreen,
	});
	const replaced = toasts
		.map((toast) => raise(batch, toast, landing, retry))
		.includes(true);
	if (showing && !replaced) uploadSettled(batch);
};
