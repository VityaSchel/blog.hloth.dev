export const triggerGlyphs = (text: string) =>
	text.replaceAll(" ", " ␣").trim();

export const triggerSpeech = (text: string) => {
	const typed = text.trimEnd();
	return typed === text ? `type ${typed}` : `type ${typed} and space`;
};
