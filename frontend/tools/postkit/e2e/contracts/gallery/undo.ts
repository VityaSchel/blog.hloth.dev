import { press } from "../keys";
import type { ContractContext } from "../run";
import { expectDisk, expectRestored, focusEditor } from "./page";

export const undoThenRedo = async (
	{ page, readDisk, before }: ContractContext,
	name: string,
) => {
	await expectDisk(page, readDisk, name);
	await focusEditor(page);
	await press(page, "history.undo");
	await expectRestored(page, readDisk, before);
	await press(page, "history.redo");
	await expectDisk(page, readDisk, name);
	await press(page, "history.undo");
	await expectRestored(page, readDisk, before);
};
