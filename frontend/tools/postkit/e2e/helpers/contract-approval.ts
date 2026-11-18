import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type {
	JSONReport,
	JSONReportSpec,
	JSONReportSuite,
} from "@playwright/test/reporter";
import { frontendRoot } from "./paths";
import { readApproved, sha256, type Approved } from "./goldens";

export const CONTRACTS = path.join(frontendRoot, "tools/postkit/e2e/contracts");
export const CONTRACTS_EXPECTED = path.join(CONTRACTS, "expected");

export const contractFile = (name: string) =>
	path.join(CONTRACTS, `${name}.contract.ts`);

export const hasContract = (name: string) => existsSync(contractFile(name));

const contractSources = (name: string) => {
	if (!hasContract(name)) return "";
	const folder = path.join(CONTRACTS, name);
	const parts = existsSync(folder)
		? readdirSync(folder, { recursive: true, encoding: "utf8" })
				.filter((file) => file.endsWith(".ts") && !file.endsWith(".test.ts"))
				.map((file) => readFileSync(path.join(folder, file), "utf8"))
		: [];
	return [readFileSync(contractFile(name), "utf8"), ...parts].join("\n");
};

export const contractExpectedFiles = (name: string) => {
	if (!existsSync(CONTRACTS_EXPECTED)) return [];
	const source = contractSources(name);
	return readdirSync(CONTRACTS_EXPECTED)
		.filter(
			(file) =>
				file.startsWith(`${name}.`) ||
				source.includes(`"${file}"`) ||
				source.includes(`'${file}'`),
		)
		.sort();
};

export const expectedDigest = (file: string) =>
	sha256(path.join(CONTRACTS_EXPECTED, file));

export const unapprovedExpected = (
	files: string[],
	approved: Approved = readApproved(),
) =>
	files.filter(
		(file) =>
			!existsSync(path.join(CONTRACTS_EXPECTED, file)) ||
			approved.contracts?.[file]?.sha256 !== expectedDigest(file),
	);

export const contractChanges = (name: string, approved = readApproved()) => {
	const files = contractExpectedFiles(name);
	const gone = Object.keys(approved.contracts ?? {}).filter(
		(file) =>
			file.startsWith(`${name}.`) &&
			!existsSync(path.join(CONTRACTS_EXPECTED, file)),
	);
	return [...unapprovedExpected(files, approved), ...gone];
};

const specsOf = (suite: JSONReportSuite): JSONReportSpec[] => [
	...suite.specs,
	...(suite.suites ?? []).flatMap(specsOf),
];

export const approveExpected = (
	approved: Approved,
	files: string[],
	approval: { approvedBy: string; date: string; passes: number },
) => {
	approved.contracts ??= {};
	for (const file of files)
		approved.contracts[file] = { sha256: expectedDigest(file), ...approval };
	for (const file of Object.keys(approved.contracts))
		if (!existsSync(path.join(CONTRACTS_EXPECTED, file)))
			delete approved.contracts[file];
};

export const contractBurnIn = (
	report: JSONReport,
	name: string,
	needed: number,
) => {
	const passes = new Map<string, number>();
	let failed = 0;
	for (const spec of report.suites.flatMap(specsOf)) {
		if (!spec.title.startsWith(`${name} · `)) continue;
		for (const entry of spec.tests) {
			if (entry.projectName !== "contracts") continue;
			for (const result of entry.results)
				if (result.status !== "skipped") {
					const ok = result.status === entry.expectedStatus;
					passes.set(spec.title, (passes.get(spec.title) ?? 0) + (ok ? 1 : 0));
					if (!ok) failed += 1;
				}
		}
	}
	const least = passes.size ? Math.min(...passes.values()) : 0;
	const problems = [
		...(passes.size ? [] : [`no contract results for ${name} in the report`]),
		...(failed ? [`${failed} contract run(s) of ${name} did not pass`] : []),
		...(passes.size && least < needed
			? [`${name}: ${least} passing runs per test, the burn-in needs ${needed}`]
			: []),
	];
	return { problems, passes: least };
};
