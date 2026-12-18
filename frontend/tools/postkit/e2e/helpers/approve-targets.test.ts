import { expect, test } from "bun:test";
import type { PlannedStory } from "blog.hloth.dev-editor/src/gallery/registry.ts";
import {
	APPROVE_USAGE,
	parseApproveArgs,
	resolveTargets,
} from "./approve-targets";

const story = (id: string, states: string[]) =>
	({
		id,
		states: states.map((name) => ({ name })),
	}) as unknown as PlannedStory;

const plan = [
	story("tooltip", ["rest", "with-kbd"]),
	story("handle", ["rest"]),
];

test("without --label every target is kept, the first one included", () => {
	expect(parseApproveArgs(["a", "b"])).toEqual({
		ok: true,
		label: undefined,
		targets: ["a", "b"],
	});
	expect(parseApproveArgs(["nope"])).toEqual({
		ok: true,
		label: undefined,
		targets: ["nope"],
	});
});

test("--label takes the next word wherever it stands", () => {
	expect(parseApproveArgs(["a", "--label", "v1", "b"])).toEqual({
		ok: true,
		label: "v1",
		targets: ["a", "b"],
	});
	expect(parseApproveArgs(["--label", "v1", "a"])).toEqual({
		ok: true,
		label: "v1",
		targets: ["a"],
	});
});

test("no target or a --label without a name is a usage error", () => {
	expect(parseApproveArgs([])).toEqual({ ok: false, problem: APPROVE_USAGE });
	expect(parseApproveArgs(["a", "--label"]).ok).toBe(false);
	expect(parseApproveArgs(["a", "--label", "--x"]).ok).toBe(false);
	expect(parseApproveArgs(["--label", "v1"])).toEqual({
		ok: false,
		problem: APPROVE_USAGE,
	});
});

test("every unknown story and state is reported, not only the last", () => {
	const { problems, resolved } = resolveTargets(
		plan,
		["nope", "zzz", "tooltip/gone", "handle"],
		undefined,
		() => "",
	);
	expect(problems).toEqual([
		"no story nope",
		"no story zzz",
		"story tooltip has no state gone",
	]);
	expect(resolved.map((entry) => entry.target)).toEqual(["handle"]);
});

test("a contract change refuses a single story unless a verifier labels it", () => {
	const changes = (id: string) =>
		id === "tooltip" ? "?? contracts/expected/tooltip.mdx" : "";
	expect(
		resolveTargets(plan, ["tooltip"], undefined, changes).problems,
	).toEqual([
		"tooltip: its contract expectations change in this working tree; a verifier approves with --label <name>",
	]);
	const labeled = resolveTargets(plan, ["tooltip/with-kbd"], "v1", changes);
	expect(labeled.problems).toEqual([]);
	expect(labeled.resolved).toMatchObject([
		{ target: "tooltip/with-kbd", state: "with-kbd" },
	]);
});
