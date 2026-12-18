import { gainMapHeadroom } from "$lib/hdr/gain-map";
import type { Plan } from "../plan";

export const reportedHeadroom = async (
	plan: Plan,
	outputs: string[],
): Promise<number | undefined> => {
	if (plan.kind !== "hdr" || !outputs[0]) return undefined;
	const stops = await gainMapHeadroom(outputs[0]);
	return stops === null ? undefined : 2 ** stops;
};
