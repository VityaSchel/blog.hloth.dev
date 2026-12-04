import type { StreamRates } from "../streams";

const AUDIO_STEPS = [32, 48, 64, 96, 128];

const AUDIO_SLACK = 1.1;

export const audioBitrateOf = (
	ceiling: string,
	streams?: StreamRates,
): string | null => {
	if (streams && !streams.hasAudio) return null;
	if (streams?.audio === undefined) return ceiling;
	const reach = (streams.audio / 1000) * AUDIO_SLACK;
	const step =
		AUDIO_STEPS.filter((kbps) => kbps <= reach).at(-1) ?? AUDIO_STEPS[0];
	return `${Math.min(Number.parseInt(ceiling, 10), step)}k`;
};

export const videoCapOf = (streams?: StreamRates, scale = 1): string[] => {
	if (streams?.video === undefined) return [];
	const kbps = Math.max(1, Math.round((streams.video / 1000) * scale));
	return ["-maxrate", `${kbps}k`, "-bufsize", `${kbps * 2}k`];
};
