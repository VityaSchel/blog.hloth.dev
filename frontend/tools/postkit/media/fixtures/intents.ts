type Intents = {
	sdr: Uint8Array;
	hdr: Uint8Array;
};

const SDR_WHITE_NITS = 203;
const HLG_PEAK_NITS = 1000;
const HLG_SYSTEM_GAMMA = 1.2;
const [HLG_A, HLG_B, HLG_C] = [0.17883277, 0.28466892, 0.55991073];

const srgbOetf = (value: number) =>
	value <= 0.0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055;

const hlgOetf = (relative: number) => {
	const display = Math.min((relative * SDR_WHITE_NITS) / HLG_PEAK_NITS, 1);
	const scene = Math.max(display, 0) ** (1 / HLG_SYSTEM_GAMMA);
	return scene <= 1 / 12
		? Math.sqrt(3 * scene)
		: HLG_A * Math.log(12 * scene - HLG_B) + HLG_C;
};

const grain = (x: number, y: number) => {
	let hash = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1);
	hash = Math.imul(hash ^ (hash >>> 15), 0x85ebca6b);
	hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
	return ((hash ^ (hash >>> 16)) >>> 0) / 0xffffffff - 0.5;
};

const sceneAt = (x: number, y: number, width: number, height: number) => {
	const u = x / (width - 1);
	const v = y / (height - 1);
	const texture =
		1 +
		0.12 * grain(x, y) +
		0.06 * Math.sin(x / 7) * Math.cos(y / 11) +
		0.1 * Math.sin((x + y) / 19) * Math.sin((x - y) / 29);
	const base = (0.05 + 0.8 * u) * texture;
	const rgb = [base * (0.6 + 0.4 * v), base * 0.8, base * (1 - 0.5 * v)];
	const radius = Math.hypot(x - width * 0.7, y - height * 0.35);
	const extent = Math.min(width, height) * 0.18;
	if (radius >= extent) return rgb;
	const boost = 1 + 4 * (1 - radius / extent) ** 1.5;
	return rgb.map(
		(channel, index) => Math.max(channel, 0.9 - index * 0.1) * boost,
	);
};

export const renderIntents = (width = 1600, height = 1200): Intents => {
	const sdr = new Uint8Array(width * height * 4);
	const hdr = new Uint32Array(width * height);
	for (let y = 0; y < height; y++)
		for (let x = 0; x < width; x++) {
			const rgb = sceneAt(x, y, width, height);
			const index = y * width + x;
			for (let channel = 0; channel < 3; channel++)
				sdr[index * 4 + channel] = Math.round(
					255 * srgbOetf(Math.min(1, rgb[channel])),
				);
			sdr[index * 4 + 3] = 255;
			const [r, g, b] = rgb.map((channel) =>
				Math.round(1023 * hlgOetf(channel)),
			);
			hdr[index] = (r | (g << 10) | (b << 20) | (3 << 30)) >>> 0;
		}
	return { sdr, hdr: new Uint8Array(hdr.buffer) };
};
