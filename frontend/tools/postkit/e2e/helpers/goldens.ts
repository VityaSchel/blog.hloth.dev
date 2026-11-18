import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { copyFile, mkdir, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { basePort, frontendRoot } from "./paths";

export const GOLDENS = path.resolve(frontendRoot, "tools/postkit/e2e/goldens");
export const APPROVED = path.join(GOLDENS, "approved.json");
export const GOLDEN_CACHE = path.join(
	homedir(),
	"Library/Caches/postkit/goldens",
);
export const reportFile = () =>
	path.join(frontendRoot, "test-results", String(basePort()), "report.json");

export type Approval = {
	sha256: string;
	approvedBy: string;
	date: string;
	passes: number;
};

export type Approved = {
	version: 1;
	files: Record<string, Approval>;
	contracts?: Record<string, Approval>;
};

export const sha256 = (file: string) =>
	createHash("sha256").update(readFileSync(file)).digest("hex");

export const readApproved = (file = APPROVED): Approved =>
	existsSync(file)
		? (JSON.parse(readFileSync(file, "utf8")) as Approved)
		: { version: 1, files: {} };

const sorted = (entries: Record<string, Approval>) =>
	Object.fromEntries(
		Object.entries(entries).sort(([a], [b]) => a.localeCompare(b)),
	);

export const writeApproved = (approved: Approved, file = APPROVED) => {
	const contracts = sorted(approved.contracts ?? {});
	const body = {
		version: 1,
		files: sorted(approved.files),
		...(Object.keys(contracts).length ? { contracts } : {}),
	};
	return writeFile(file, `${JSON.stringify(body, null, "\t")}\n`);
};

export const relativeGolden = (file: string) =>
	path.relative(GOLDENS, file).split(path.sep).join("/");

export type GoldenState = "approved" | "unapproved" | "missing";

export const goldenState = (
	file: string,
	approved = readApproved(),
): { state: GoldenState; sha256?: string } => {
	if (!existsSync(file)) return { state: "missing" };
	const digest = sha256(file);
	const entry = approved.files[relativeGolden(file)];
	return {
		state: entry?.sha256 === digest ? "approved" : "unapproved",
		sha256: digest,
	};
};

export const cachedGolden = (digest: string, extension: string) =>
	path.join(GOLDEN_CACHE, `${digest}${extension}`);

export const keepApprovedCopy = async (file: string, digest: string) => {
	await mkdir(GOLDEN_CACHE, { recursive: true });
	const extension = file.endsWith(".aria.yml")
		? ".aria.yml"
		: path.extname(file);
	const target = cachedGolden(digest, extension);
	if (!existsSync(target)) await copyFile(file, target);
};
