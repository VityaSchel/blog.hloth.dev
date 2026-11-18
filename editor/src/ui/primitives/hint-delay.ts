import { getContext, setContext } from "svelte";

const KEY = Symbol("postkit-hint-delay");

export const HINT_DELAY = 500;

export const provideHintDelay = (delay: number) => setContext(KEY, delay);

export const hintDelay = () =>
	getContext<number | undefined>(KEY) ?? HINT_DELAY;
