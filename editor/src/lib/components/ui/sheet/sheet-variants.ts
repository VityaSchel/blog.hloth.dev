import { tv } from "tailwind-variants";

export const sheetContentClass = tv({
	base: "fixed flex flex-col bg-popover text-chrome-sm text-postkit-ink shadow-(--postkit-elevation) ring-1 ring-border outline-none ease-[cubic-bezier(0.2,0.8,0.2,1)] data-closed:animate-out data-closed:duration-(--postkit-motion-fast-out) data-closed:fade-out-0 data-open:animate-in data-open:duration-(--postkit-motion-slow) data-open:fade-in-0 motion-reduce:data-closed:slide-out-to-bottom-0 motion-reduce:data-open:slide-in-from-bottom-0",
	variants: {
		side: {
			bottom:
				"inset-x-0 bottom-0 max-h-[50vh] rounded-t-xl data-closed:slide-out-to-bottom-6 data-open:slide-in-from-bottom-6",
			top: "inset-x-0 top-0 max-h-[50vh] rounded-b-xl data-closed:slide-out-to-top-6 data-open:slide-in-from-top-6",
			left: "inset-y-0 left-0 w-80 max-w-[calc(100vw-32px)] rounded-r-xl data-closed:slide-out-to-left-6 data-open:slide-in-from-left-6",
			right:
				"inset-y-0 right-0 w-80 max-w-[calc(100vw-32px)] rounded-l-xl data-closed:slide-out-to-right-6 data-open:slide-in-from-right-6",
		},
		modal: {
			false: "z-(--postkit-z-panel)",
			true: "z-(--postkit-z-dialog) shadow-(--postkit-elevation-dialog)",
		},
	},
	defaultVariants: { side: "bottom", modal: false },
});
