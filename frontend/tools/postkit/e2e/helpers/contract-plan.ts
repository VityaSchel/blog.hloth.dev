import {
	CHECK_IDS,
	type Cell,
	type CheckId,
	type Contract,
	type ContractAction,
	type PlannedTest,
} from "./contract-types";

const plain = (check: CheckId, name: string): PlannedTest => ({
	check,
	name,
	kind: "plain",
});

const perAction = (
	check: CheckId,
	actions: ContractAction[],
	name: (action: ContractAction) => string,
): PlannedTest[] =>
	actions.map((action) => ({
		check,
		name: name(action),
		kind: "action",
		action,
	}));

const declared = (spec: Contract): Record<CheckId, PlannedTest[]> => {
	const actions = spec.actions ?? [];
	const opens = Boolean(spec.open.mouse || spec.open.keyboard);
	const surfaceOpens = opens && !spec.open.chooser;
	const keyed = actions.filter((action) => action.shortcut || action.chord);
	const bytes = actions.filter((action) => action.bytes);
	return {
		C1: spec.open.mouse ? [plain("C1", "opens by mouse")] : [],
		C2: spec.open.keyboard ? [plain("C2", "opens by keyboard")] : [],
		C3: keyed.length
			? [
					...(surfaceOpens
						? [plain("C3", "every shown shortcut is declared")]
						: []),
					...perAction("C3", keyed, (action) => `shortcut · ${action.name}`),
				]
			: [],
		C4: spec.focusOnOpen ? [plain("C4", "focus on open")] : [],
		C5: spec.movement ? [plain("C5", `movement · ${spec.movement}`)] : [],
		C6: spec.escapeReturnsTo ? [plain("C6", "Escape restores")] : [],
		C7: surfaceOpens ? [plain("C7", "outside click closes")] : [],
		C8: (spec.disabled ?? []).map((item) => ({
			check: "C8",
			name: `disabled · ${item.item}`,
			kind: "disabled",
			item,
		})),
		C9: perAction("C9", bytes, (action) => `bytes · ${action.name}`),
		C10: perAction(
			"C10",
			bytes.filter((action) => action.undo !== false),
			(action) => `undo · ${action.name}`,
		),
		C11: opens || actions.length ? [plain("C11", "no console errors")] : [],
		C12: surfaceOpens
			? (spec.widths ?? [720]).map((width) => ({
					check: "C12",
					name: `geometry · ${width}`,
					kind: "width",
					width,
				}))
			: [],
		C13: spec.reopen ? [plain("C13", "reopen in every route order")] : [],
		C14: spec.persist ? [plain("C14", "persists through reload")] : [],
	};
};

export const coverageOf = (spec: Contract): Record<CheckId, Cell> => {
	const tests = declared(spec);
	return Object.fromEntries(
		CHECK_IDS.map((check): [CheckId, Cell] => {
			const reason = spec.na?.[check];
			if (reason) return [check, { state: "na", reason }];
			const names = tests[check].map((test) => test.name);
			return [
				check,
				names.length ? { state: "tests", names } : { state: "hole" },
			];
		}),
	) as Record<CheckId, Cell>;
};

export const planContract = (spec: Contract): PlannedTest[] => [
	...CHECK_IDS.flatMap((check) =>
		spec.na?.[check] ? [] : declared(spec)[check],
	),
	...Object.keys(spec.steps ?? {}).map((name): PlannedTest => ({
		check: "step",
		name,
		kind: "step",
	})),
];

export const testTitle = (spec: Contract, test: PlannedTest) =>
	`${spec.component} · ${test.check === "step" ? "step" : test.check} ${test.name}`;

export const holesOf = (spec: Contract) =>
	CHECK_IDS.filter((check) => coverageOf(spec)[check].state === "hole");

export const pressedIds = (spec: Contract) => [
	...(spec.actions ?? []).flatMap((action) =>
		action.shortcut ? [action.shortcut] : [],
	),
	...(spec.open.keyboard?.keys ?? []),
	...(spec.presses ?? []),
];

const PRESS_CALL =
	/\b(?:press|pressStep|extend)\(\s*[\w.]+\s*,\s*["'`]([a-z]+\.[A-Za-z0-9.]+)["'`]/g;

export const pressedInSource = (source: string) =>
	[...source.matchAll(PRESS_CALL)].map((match) => match[1]!);

const DATED = /^(\d{4}-\d{2}-\d{2}): \S/;
const today = () => new Date().toISOString().slice(0, 10);
const localTitle = (spec: Contract, title: string) =>
	title.slice(`${spec.component} · `.length);

export const knownDefectOf = (spec: Contract, title: string, on = today()) => {
	const found = Object.entries(spec.knownDefects ?? {}).find(([pattern]) =>
		new RegExp(pattern).test(localTitle(spec, title)),
	);
	const until = found?.[1].match(DATED)?.[1];
	return found && until && on <= until
		? `known defect until ${found[1]}`
		: undefined;
};

export const knownDefectProblems = (spec: Contract, on = today()) => {
	const titles = planContract(spec).map((test) =>
		localTitle(spec, testTitle(spec, test)),
	);
	return Object.entries(spec.knownDefects ?? {}).flatMap(
		([pattern, reason]) => {
			const until = reason.match(DATED)?.[1];
			const where = `${spec.component} knownDefects "${pattern}"`;
			if (!until)
				return [`${where}: the reason must start with "YYYY-MM-DD: "`];
			if (on > until) return [`${where}: expired on ${until}`];
			return titles.some((title) => new RegExp(pattern).test(title))
				? []
				: [`${where}: matches no generated test`];
		},
	);
};

export const knownDefectLines = (contracts: Contract[]) =>
	contracts.flatMap((spec) =>
		Object.entries(spec.knownDefects ?? {}).map(
			([pattern, reason]) =>
				`- ${spec.component} ${pattern}: expected to fail until ${reason}`,
		),
	);
