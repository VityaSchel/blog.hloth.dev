import type { Locator, Page } from "@playwright/test";

export const CHECKS = {
	C1: "opens by mouse",
	C2: "opens by keyboard",
	C3: "every shown shortcut works",
	C4: "focus on open",
	C5: "keyboard movement",
	C6: "Escape restores",
	C7: "outside click closes",
	C8: "disabled is inert and explained",
	C9: "disk bytes exact",
	C10: "one undo restores bytes and files",
	C11: "no console errors",
	C12: "geometry",
	C13: "reopen in every route order",
	C14: "persistence through reload",
} as const;

export type CheckId = keyof typeof CHECKS;
export const CHECK_IDS = Object.keys(CHECKS) as CheckId[];

export type ContractFixture =
	"blocks" | "uploads" | "carousel" | "gallery" | "real-post";
export type ContractWidth = 720 | 1280;
export type Lane = "C" | "M" | "P" | "H" | "T";
export type Role = Parameters<Page["getByRole"]>[0];

export type Target =
	{ role: Role; name: string | RegExp } | { selector: string };

export type Opener = (page: Page, at?: string) => Promise<unknown>;

export type ContractAction = {
	name: string;
	item?: string;
	role?: Role;
	at?: string;
	prepare?: (page: Page, surface: Locator) => Promise<unknown>;
	run?: (page: Page, surface: Locator) => Promise<unknown>;
	shortcut?: string;
	chord?: string;
	caret?: string;
	bytes?: string;
	effect?: (page: Page) => Promise<unknown>;
	range?: string[];
	blur?: boolean;
	undo?: false;
};

export type DisabledItem = {
	item: string;
	role?: Role;
	caret?: string;
	at?: string;
};

export type Chooser = { multiple: boolean; accept?: string[] };

export type ContractContext = {
	page: Page;
	spec: Contract;
	before: string;
	directory: string;
	readDisk: () => Promise<string>;
	surface: () => Locator;
	open: (route?: "mouse" | "keyboard", at?: string) => Promise<void>;
	close: () => Promise<void>;
	caretAt: (text: string) => Promise<void>;
};

export type Contract = {
	component: string;
	owner: Lane;
	fixture: ContractFixture;
	surface: string;
	scopes?: string[];
	presses?: string[];
	open: {
		mouse?: Opener;
		keyboard?: { caret: string; keys: string[] };
		chooser?: Chooser;
	};
	focusOnOpen?: Target;
	movement?: "roving" | "trap" | "pass-through";
	escapeReturnsTo?: "editor" | Target;
	outside?: { x: number; y: number };
	actions?: ContractAction[];
	disabled?: DisabledItem[];
	widths?: ContractWidth[];
	firefoxPrefs?: Record<string, string | number | boolean>;
	reopen?: {
		mouse: [string, string];
		keyboard: string;
		target: (page: Page) => Promise<string | null>;
	};
	persist?: {
		action: string;
		check?: (page: Page, surface: Locator) => Promise<unknown>;
	};
	waive?: Record<string, string>;
	knownDefects?: Record<string, string>;
	na?: Partial<Record<CheckId, string>>;
	steps?: Record<string, (context: ContractContext) => Promise<unknown>>;
};

export type PlannedTest =
	| { check: CheckId; name: string; kind: "plain" }
	| { check: CheckId; name: string; kind: "action"; action: ContractAction }
	| { check: CheckId; name: string; kind: "disabled"; item: DisabledItem }
	| { check: CheckId; name: string; kind: "width"; width: ContractWidth }
	| { check: "step"; name: string; kind: "step" };

export type Cell =
	| { state: "tests"; names: string[] }
	| { state: "na"; reason: string }
	| { state: "hole" };

declare global {
	var __contractCollector: Contract[] | undefined;
}
