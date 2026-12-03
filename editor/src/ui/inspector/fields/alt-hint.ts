import { formatKeys } from "../../primitives/shortcut";

const sentence = (...parts: (string | undefined)[]) =>
	parts.filter(Boolean).join(" ");

const enter = () => formatKeys("Enter");
const commit = () => formatKeys("Mod-Enter");

export const altHint = (description: string | undefined) =>
	sentence(description, `${enter()} adds a line, ${commit()} moves on.`);

export const itemAltHint = (others: number, description: string | undefined) =>
	others
		? `${others} more without alt. ${commit()} goes to the next item.`
		: sentence(
				description,
				`${enter()} adds a line, ${commit()} goes to the next item.`,
			);
