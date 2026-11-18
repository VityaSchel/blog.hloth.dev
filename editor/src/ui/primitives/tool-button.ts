import { cn } from "../../lib/utils";

export type ToolSize = "icon" | "icon-xs";

const SIZE: Record<ToolSize, string> = {
	icon: "size-8 min-w-8 px-0",
	"icon-xs": "size-6 min-w-6 px-0 [&_svg:not([class*='size-'])]:size-3",
};

export const toolButtonClass = (size: ToolSize, className?: string) =>
	cn(
		"inline-flex shrink-0 items-center justify-center rounded-md text-postkit-ink outline-none select-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 hover:bg-postkit-hover hover:text-postkit-ink focus-visible:border-transparent focus-visible:ring-0 focus-ring",
		"aria-pressed:bg-postkit-on aria-pressed:inset-ring aria-pressed:inset-ring-ring data-[state=on]:bg-postkit-on data-[state=on]:inset-ring data-[state=on]:inset-ring-ring",
		"aria-disabled:cursor-default aria-disabled:opacity-50 aria-disabled:hover:bg-transparent",
		SIZE[size],
		className,
	);

export const swallowWhen =
	<E extends Event>(blocked: () => boolean, handler?: (event: E) => void) =>
	(event: E) => {
		if (blocked()) {
			event.preventDefault();
			event.stopImmediatePropagation();
			return;
		}
		handler?.(event);
	};
