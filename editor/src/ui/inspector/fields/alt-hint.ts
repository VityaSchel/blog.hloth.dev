import { formatKeys } from "../../primitives/shortcut";

const sentence = (...parts: (string | undefined)[]) =>
	parts.filter(Boolean).join(" ");

const enter = () => formatKeys("Enter");
const commit = () => formatKeys("Mod-Enter");

export const altHint = (description: string | undefined) =>
	sentence(description, `${enter()} adds a line, ${commit()} moves on.`);

export const itemAltHint = (
	others: number,
	description: string | undefined,
	last: boolean,
) => {
	const next = last ? "" : `${commit()} goes to the next item.`;
	return others
		? sentence(`${others} more without alt.`, next)
		: sentence(
				description,
				`${enter()} adds a line${last ? "." : `, ${next}`}`,
			);
};
