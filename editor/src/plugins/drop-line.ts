import type { DropMode, Placement } from "../chrome/drop-rules";
import type { Rect } from "../chrome/geometry";

export type ShownLine = {
	rect: Rect;
	placement: Placement;
	mode: DropMode | null;
};

type LineListener = (line: ShownLine | null) => void;

const listeners = new Set<LineListener>();

export const watchDropLine = (listener: LineListener) => {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
};

export const paintDropLine = (line: ShownLine | null) => {
	for (const listener of listeners) listener(line);
};
