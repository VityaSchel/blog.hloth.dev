const HINTS: Record<string, string> = {
	url: "https://…",
	alt: "Describe what it shows",
	emoji: "e.g. 💡",
	service: "e.g. youtube",
};

export const fieldHint = (name: string): string | undefined => HINTS[name];

const RATIO = /^\s*([\d.]+)\s*\/\s*([\d.]+)\s*$/;

export const numericText = (text: string) => {
	const ratio = RATIO.exec(text);
	const value = ratio ? Number(ratio[1]) / Number(ratio[2]) : Number(text);
	return text.trim() && Number.isFinite(value)
		? String(Number(value.toFixed(4)))
		: "";
};
