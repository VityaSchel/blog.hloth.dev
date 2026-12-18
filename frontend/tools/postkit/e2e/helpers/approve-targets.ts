import type { PlannedStory } from "blog.hloth.dev-editor/src/gallery/registry.ts";

export const APPROVE_USAGE =
	"usage: bun run goldens:approve <story>[/<state>] ... [--label <verifier>]";

export type ApproveArgs =
	| { ok: true; label?: string; targets: string[] }
	| { ok: false; problem: string };

export const parseApproveArgs = (args: string[]): ApproveArgs => {
	const labelAt = args.indexOf("--label");
	const label = labelAt >= 0 ? args[labelAt + 1] : undefined;
	if (labelAt >= 0 && (!label || label.startsWith("--")))
		return { ok: false, problem: `--label needs a name; ${APPROVE_USAGE}` };
	const targets = args.filter(
		(arg, index) =>
			!arg.startsWith("--") && (labelAt < 0 || index !== labelAt + 1),
	);
	if (!targets.length) return { ok: false, problem: APPROVE_USAGE };
	return { ok: true, label, targets };
};

export type ApproveTarget = {
	target: string;
	story: PlannedStory;
	state?: string;
};

export const resolveTargets = (
	plan: PlannedStory[],
	targets: string[],
	label: string | undefined,
	contractChanges: (story: string) => string,
) => {
	const problems: string[] = [];
	const resolved: ApproveTarget[] = [];
	for (const target of targets) {
		const [id, state] = target.split("/");
		const story = plan.find((entry) => entry.id === id);
		if (!story) {
			problems.push(`no story ${id}`);
			continue;
		}
		if (state && !story.states.some((entry) => entry.name === state)) {
			problems.push(`story ${id} has no state ${state}`);
			continue;
		}
		if (!label && contractChanges(id)) {
			problems.push(
				`${id}: its contract expectations change in this working tree; a verifier approves with --label <name>`,
			);
			continue;
		}
		resolved.push({ target, story, state });
	}
	return { problems, resolved };
};
