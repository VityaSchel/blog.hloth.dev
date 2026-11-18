import type { Platform } from "blog.hloth.dev-shared/src/shortcut-format";
import { platform as detected } from "../../commands/platform";
import { chordKeys, formatKeys } from "../primitives/shortcut";
import { NEXT_REGION } from "./focus-regions";

export const regionHint = (platform: Platform = detected) => {
	const [keys] = chordKeys(NEXT_REGION, { platform });
	return keys
		? `${formatKeys(keys, platform)} jumps to the text and back`
		: undefined;
};
