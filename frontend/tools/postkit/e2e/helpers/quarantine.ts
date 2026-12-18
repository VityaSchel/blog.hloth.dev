import { test, type Page } from "@playwright/test";
import { quarantineEntries, type QuarantineEntry } from "./quarantine-grep";

export {
	QUARANTINE_FILE,
	quarantineEntries,
	type QuarantineEntry,
} from "./quarantine-grep";

const inQuarantineProject = () => test.info().project.name === "quarantine";

const today = () => new Date().toISOString().slice(0, 10);

const reasonOf = (entry: QuarantineEntry) =>
	`quarantined until ${entry.expires}, owner ${entry.owner}: ${entry.reason}`;

const activeEntry = (id: string, browserName: string) =>
	!inQuarantineProject() &&
	quarantineEntries().find(
		(entry) =>
			entry.id === id &&
			entry.browser === browserName &&
			today() <= entry.expires,
	);

export const quarantine = (id: string) => {
	for (const entry of quarantineEntries().filter((item) => item.id === id))
		test.fixme(
			({ browserName }) =>
				!inQuarantineProject() &&
				browserName === entry.browser &&
				today() <= entry.expires,
			reasonOf(entry),
		);
};

const engineOf = (page: Page) => page.context().browser()!.browserType().name();

export const quarantineTest = (page: Page, id: string) => {
	const entry = activeEntry(id, engineOf(page));
	test.fixme(!!entry, entry ? reasonOf(entry) : "");
};

export const quarantinedCheck = (page: Page, id: string) => {
	const entry = activeEntry(id, engineOf(page));
	if (entry)
		test.info().annotations.push({
			type: "quarantine",
			description: reasonOf(entry),
		});
	return !!entry;
};
