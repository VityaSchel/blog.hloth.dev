import { getContext, setContext } from "svelte";

export type StatusSource = {
	readonly label: string;
	readonly visible: boolean;
	readonly quiet: boolean;
};

const KEY = Symbol("postkit-status");

export const provideStatus = (source: StatusSource) => setContext(KEY, source);

export const statusSource = () => getContext<StatusSource | undefined>(KEY);
