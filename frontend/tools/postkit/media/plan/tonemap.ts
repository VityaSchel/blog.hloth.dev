const tonemap = (source: string, target: string, stops: string) => [
	"avifgainmaputil",
	"tonemap",
	source,
	target,
	"--headroom",
	stops,
	"--ignore-profile",
];

const resize = (file: string, width: number) => [
	"magick",
	file,
	"-resize",
	`${width}x`,
	"-strip",
	file,
];

export const tonemapPair = (
	source: string,
	base: string,
	alternate: string,
	width: number | null,
	stops: number,
): string[][] => [
	tonemap(source, base, "0"),
	tonemap(source, alternate, stops.toFixed(4)),
	...(width === null
		? []
		: [base, alternate].map((file) => resize(file, width))),
];

export const tonemapCicp = (primaries: number): [string, string] => [
	`${primaries}/13/6`,
	`${primaries}/16/6`,
];
