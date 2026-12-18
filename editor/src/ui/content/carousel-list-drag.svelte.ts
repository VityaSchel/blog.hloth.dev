import { carriesFiles, gapAt, reorderTarget } from "./carousel-grid";

export const EDGE = 32;
export const MAX_SPEED = 12;
const ROW_TYPE = "application/x-postkit-carousel-row";

const ramp = (distance: number) =>
	Math.ceil((MAX_SPEED * (EDGE - Math.max(0, distance))) / EDGE);

export const autoscrollSpeed = (y: number, top: number, bottom: number) => {
	if (bottom - top < EDGE * 2) return 0;
	if (y - top < EDGE) return -ramp(y - top);
	if (bottom - y < EDGE) return ramp(bottom - y);
	return 0;
};

export const scrollerOf = (element: HTMLElement): HTMLElement | null => {
	for (let node = element.parentElement; node; node = node.parentElement) {
		const { overflowY } = getComputedStyle(node);
		if (/auto|scroll/.test(overflowY) && node.scrollHeight > node.clientHeight)
			return node;
	}
	return null;
};

export type ListDragStart = { from: number | null; gap: number | null };

type Handlers = {
	onfiles: (files: File[], gap: number) => void;
	onreorder: (from: number, to: number) => void;
};

export class ListDrag {
	gap = $state<number | null>(null);
	from = $state<number | null>(null);
	#grid: () => HTMLElement | null;
	#handlers: () => Handlers;
	#frame = 0;
	#speed = 0;
	#y = 0;
	#scroller: HTMLElement | null = null;

	constructor(
		grid: () => HTMLElement | null,
		handlers: () => Handlers,
		start: ListDragStart | null = null,
	) {
		this.#grid = grid;
		this.#handlers = handlers;
		this.from = start?.from ?? null;
		this.gap = start?.gap ?? null;
	}

	over = (event: DragEvent) => {
		const grid = this.#grid();
		if (!grid || (this.from === null && !carriesFiles(event))) return;
		event.preventDefault();
		event.stopPropagation();
		if (event.dataTransfer)
			event.dataTransfer.dropEffect = this.from === null ? "copy" : "move";
		this.gap = gapAt(grid, event.clientY);
		this.#track(grid, event.clientY);
	};

	leave = (event: DragEvent) => {
		const box = this.#grid()?.getBoundingClientRect();
		const { clientX: x, clientY: y } = event;
		if (this.#inEdge(y)) return;
		if (!box || x < box.left || x > box.right || y < box.top || y > box.bottom)
			this.gap = null;
	};

	drop = (event: DragEvent) => {
		const grid = this.#grid();
		if (!grid || (this.from === null && !carriesFiles(event))) return;
		event.preventDefault();
		event.stopPropagation();
		const at = this.gap ?? gapAt(grid, event.clientY);
		const files = Array.from(event.dataTransfer?.files ?? []);
		const { from } = this;
		const { onfiles, onreorder } = this.#handlers();
		if (files.length) onfiles(files, at);
		else if (from !== null && at !== from && at !== from + 1)
			onreorder(from, reorderTarget(from, at));
		this.reset();
	};

	start = (index: number) => (event: DragEvent) => {
		this.from = index;
		event.dataTransfer?.setData(ROW_TYPE, String(index));
		if (event.dataTransfer) event.dataTransfer.effectAllowed = "move";
	};

	reset = () => {
		this.gap = null;
		this.from = null;
		this.#speed = 0;
		cancelAnimationFrame(this.#frame);
		this.#frame = 0;
		this.#listen(null);
	};

	#inEdge(y: number) {
		const box = this.#scroller?.getBoundingClientRect();
		return Boolean(box && autoscrollSpeed(y, box.top, box.bottom));
	}

	#outside = (event: DragEvent) => {
		const grid = this.#grid();
		if (!grid || grid.contains(event.target as Node)) return;
		if (event.type === "drop")
			return void (this.gap !== null && this.drop(event));
		if (this.#inEdge(event.clientY)) return this.over(event);
		this.gap = null;
		this.#speed = 0;
	};

	#listen(scroller: HTMLElement | null) {
		if (this.#scroller === scroller) return;
		for (const type of ["dragover", "drop"])
			this.#scroller?.removeEventListener(type, this.#outside as EventListener);
		this.#scroller = scroller;
		for (const type of ["dragover", "drop"])
			scroller?.addEventListener(type, this.#outside as EventListener);
	}

	#track(grid: HTMLElement, y: number) {
		const scroller = scrollerOf(grid);
		this.#y = y;
		this.#listen(scroller);
		if (!scroller) return void (this.#speed = 0);
		const box = scroller.getBoundingClientRect();
		this.#speed = autoscrollSpeed(y, box.top, box.bottom);
		if (this.#speed && !this.#frame)
			this.#frame = requestAnimationFrame(() => this.#tick(grid, scroller));
	}

	#tick(grid: HTMLElement, scroller: HTMLElement) {
		this.#frame = 0;
		if (!this.#speed || this.gap === null) return;
		scroller.scrollTop += this.#speed;
		this.gap = gapAt(grid, this.#y);
		this.#frame = requestAnimationFrame(() => this.#tick(grid, scroller));
	}
}
