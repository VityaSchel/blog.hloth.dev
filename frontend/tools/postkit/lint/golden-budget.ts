import {
	expectedGoldens,
	type Group,
	type PlannedStory,
} from "blog.hloth.dev-editor/src/gallery/registry.ts";

export const MB = 1_000_000;
export const TOTAL_CAP = 36 * MB;
export const FILE_CAP = 200_000;
export const GROUP_CAPS: Record<Group, number> = {
	chrome: 11 * MB,
	content: 13 * MB,
	panels: 12 * MB,
};
export const WIDTH_CAPS = { 1280: 70, 1600: 8 } as const;
export const ARIA_ONLY_TARGET: Record<Group, number> = {
	chrome: 0.3,
	content: 0.25,
	panels: 0.25,
};

export type GoldenFile = { relative: string; bytes: number };

const megabytes = (bytes: number) => `${(bytes / MB).toFixed(2)} MB`;

export const budgetProblems = (files: GoldenFile[], plan: PlannedStory[]) => {
	const problems: string[] = [];
	const expected = new Set(expectedGoldens(plan));
	const present = new Set(files.map((file) => file.relative));
	const groupOf = new Map(plan.map((story) => [story.id, story.group]));
	const pngs = files.filter((file) => file.relative.endsWith(".png"));
	const total = pngs.reduce((sum, file) => sum + file.bytes, 0);
	if (total > TOTAL_CAP)
		problems.push(
			`goldens total ${megabytes(total)}, cap ${megabytes(TOTAL_CAP)}`,
		);
	for (const file of pngs)
		if (file.bytes > FILE_CAP)
			problems.push(
				`${file.relative}: ${Math.round(file.bytes / 1000)} KB, cap ${FILE_CAP / 1000} KB (an unclipped frame?)`,
			);
	for (const [group, cap] of Object.entries(GROUP_CAPS)) {
		const bytes = pngs
			.filter((file) => groupOf.get(file.relative.split("/")[0]) === group)
			.reduce((sum, file) => sum + file.bytes, 0);
		if (bytes > cap)
			problems.push(
				`group ${group}: ${megabytes(bytes)}, cap ${megabytes(cap)}`,
			);
	}
	for (const [width, cap] of Object.entries(WIDTH_CAPS)) {
		const states = plan.flatMap((story) =>
			story.states.filter((state) =>
				state.widths.includes(Number(width) as 1280),
			),
		).length;
		if (states > cap)
			problems.push(`${states} states shoot at ${width}, cap ${cap}`);
	}
	for (const relative of present)
		if (!expected.has(relative))
			problems.push(`${relative}: orphan, no story state shoots it`);
	for (const relative of expected)
		if (!present.has(relative))
			problems.push(`${relative}: hole, the state has no golden yet`);
	return { problems, total };
};

export const ariaOnlyShare = (plan: PlannedStory[]) =>
	(Object.keys(GROUP_CAPS) as Group[]).map((group) => {
		const states = plan
			.filter((story) => story.group === group)
			.flatMap((story) => story.states);
		const share = states.length
			? states.filter((state) => state.ariaOnly).length / states.length
			: 0;
		return {
			group,
			states: states.length,
			share,
			target: ARIA_ONLY_TARGET[group],
		};
	});
