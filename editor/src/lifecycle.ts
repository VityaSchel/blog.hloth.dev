import { physicalCode } from "./commands/key-codes";

type Handlers = {
	focus: (focused: boolean) => void;
	drag: (dragging: boolean) => void;
	layout: () => void;
	save: () => void;
};

export const bindEditorEvents = (dom: HTMLElement, handlers: Handlers) => {
	const observer = new ResizeObserver(handlers.layout);
	observer.observe(dom);
	const onFocus = () => handlers.focus(true);
	const onBlur = () => handlers.focus(false);
	const onMouseDown = () => handlers.drag(true);
	const onMouseUp = () => handlers.drag(false);
	const onKeyDown = (event: KeyboardEvent) => {
		if (
			(event.metaKey || event.ctrlKey) &&
			(event.key === "s" ||
				(!/^[a-z]$/i.test(event.key) && physicalCode(event) === "KeyS"))
		) {
			event.preventDefault();
			handlers.save();
		}
	};
	dom.addEventListener("focus", onFocus);
	dom.addEventListener("blur", onBlur);
	dom.addEventListener("mousedown", onMouseDown);
	window.addEventListener("mouseup", onMouseUp);
	window.addEventListener("keydown", onKeyDown);
	return () => {
		observer.disconnect();
		dom.removeEventListener("focus", onFocus);
		dom.removeEventListener("blur", onBlur);
		dom.removeEventListener("mousedown", onMouseDown);
		window.removeEventListener("mouseup", onMouseUp);
		window.removeEventListener("keydown", onKeyDown);
	};
};
