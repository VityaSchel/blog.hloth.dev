import { expect, test } from "@playwright/test";
import { releaseEditor, waitForRenders } from "../helpers/editor";
import { useFixture, type FixtureName } from "../helpers/fixture";
import {
	caretAt,
	closeSurface,
	openSurface,
	surfaceOf,
} from "../helpers/contract-page";
import { BODIES } from "../helpers/contract-checks";
import { engineUse } from "../helpers/projects";
import { watchSvelteErrors } from "../helpers/svelte-errors";
import { quarantineEntries, quarantineTest } from "../helpers/quarantine";
import {
	holesOf,
	knownDefectOf,
	planContract,
	testTitle,
} from "../helpers/contract-plan";
import {
	CHECKS,
	type Contract,
	type ContractContext,
	type ContractFixture,
} from "../helpers/contract-types";

export type {
	Contract,
	ContractAction,
	ContractContext,
} from "../helpers/contract-types";
export type { UndoRow } from "../helpers/undo-rows";

const FIXTURES: Record<ContractFixture, FixtureName> = {
	blocks: "blocks",
	uploads: "uploads",
	carousel: "carousel",
	gallery: "gallery",
	"real-post": "markdown",
};

const launchWith = (prefs: Contract["firefoxPrefs"]) => {
	const base = engineUse("firefox")?.launchOptions;
	return {
		...base,
		firefoxUserPrefs: { ...base?.firefoxUserPrefs, ...prefs },
	};
};

const quarantined = (title: string) =>
	quarantineEntries().find((entry) =>
		entry.tests?.some((pattern) => new RegExp(pattern).test(title)),
	)?.id;

const register = (spec: Contract) => {
	const fixture = useFixture(FIXTURES[spec.fixture]);
	let context: ContractContext | undefined;
	let svelteErrors: string[] = [];
	test.use({ viewport: { width: 720, height: 900 } });
	if (spec.firefoxPrefs)
		test.use({ launchOptions: launchWith(spec.firefoxPrefs) });
	test.beforeEach(async ({ page }) => {
		svelteErrors = watchSvelteErrors(page);
		await fixture.write();
		const before = await fixture.source();
		await fixture.open(page);
		await waitForRenders(page);
		context = {
			page,
			spec,
			before,
			directory: fixture.directory,
			readDisk: fixture.readDisk,
			surface: () => surfaceOf(page, spec),
			open: (route, at) => openSurface(page, spec, route, at),
			close: () => closeSurface(page, spec),
			caretAt: (text) => caretAt(page, text),
		};
	});
	test.afterEach(async ({ page }) => {
		await releaseEditor(page);
		expect(svelteErrors, "Svelte runtime errors").toEqual([]);
	});
	for (const check of holesOf(spec))
		test(`${spec.component} · ${check} ${CHECKS[check]}`, () => {
			throw new Error(
				`${spec.component}: ${check} (${CHECKS[check]}) has no declaration and no na reason`,
			);
		});
	for (const planned of planContract(spec)) {
		const title = testTitle(spec, planned);
		const held = quarantined(title);
		const known = knownDefectOf(spec, title);
		test(title, async ({ page }) => {
			if (held) quarantineTest(page, held);
			test.fail(!!known, known);
			await BODIES[planned.check](context!, planned);
		});
	}
};

export const contract = (spec: Contract) => {
	const collector = globalThis.__contractCollector;
	if (collector) collector.push(spec);
	else register(spec);
	return spec;
};
