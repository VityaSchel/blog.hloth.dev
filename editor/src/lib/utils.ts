import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

export const mergeClasses = extendTailwindMerge({
	extend: { theme: { text: ["chrome-xs", "chrome-sm", "chrome-md"] } },
});

export const cn = (...inputs: ClassValue[]) => mergeClasses(clsx(inputs));

export type WithoutChild<T> = T extends { child?: unknown }
	? Omit<T, "child">
	: T;

export type WithoutChildren<T> = T extends { children?: unknown }
	? Omit<T, "children">
	: T;

export type WithoutChildrenOrChild<T> = WithoutChildren<WithoutChild<T>>;

export type WithElementRef<T, U extends HTMLElement = HTMLElement> = T & {
	ref?: U | null;
};
