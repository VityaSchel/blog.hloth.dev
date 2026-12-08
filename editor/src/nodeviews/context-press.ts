import { platform } from "../commands/platform";

export const contextPress = (event: Event) =>
	event instanceof MouseEvent &&
	(event.button === 2 ||
		(event.button === 0 && event.ctrlKey && platform === "mac"));

export const holdContextPress = (event: Event) => {
	if (!contextPress(event)) return false;
	event.preventDefault();
	return true;
};
