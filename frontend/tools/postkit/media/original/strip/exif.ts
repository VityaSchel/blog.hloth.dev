import { ascii, concat, startsWith, text, u16, u32, viewOf } from "./bytes";

export const EXIF_PREFIX = "Exif\0\0";

const APPLE_NOTE = "Apple iOS\0";
const [ORIENTATION, EXIF_DIRECTORY, MAKER_NOTE] = [0x0112, 0x8769, 0x927c];
const [HDR_HEADROOM, HDR_GAIN] = [0x21, 0x30];
const [SHORT, LONG, UNDEFINED, RATIONAL] = [3, 4, 7, 10];

type Entry = { count: number; at: number };
export type AppleHeadroom = { headroom: Uint8Array; gain: Uint8Array };
export type NeededExif = {
	orientation: number;
	apple: AppleHeadroom | null;
};

const directoryAt = (view: DataView, at: number, little: boolean) =>
	new Map(
		Array.from({ length: view.getUint16(at, little) }, (_, index) => {
			const entry = at + 2 + index * 12;
			return [
				view.getUint16(entry, little),
				{ count: view.getUint32(entry + 4, little), at: entry + 8 },
			] as [number, Entry];
		}),
	);

const appleHeadroomOf = (note: Uint8Array): AppleHeadroom | null => {
	if (!startsWith(note, APPLE_NOTE)) return null;
	const view = viewOf(note);
	const little = ascii(note, 12, 14) === "II";
	const tags = directoryAt(view, APPLE_NOTE.length + 4, little);
	const rational = (tag: number) => {
		const entry = tags.get(tag);
		if (!entry) return null;
		const from = view.getUint32(entry.at, little);
		return u32(view.getUint32(from, little), view.getUint32(from + 4, little));
	};
	const [headroom, gain] = [rational(HDR_HEADROOM), rational(HDR_GAIN)];
	return headroom && gain ? { headroom, gain } : null;
};

const readTiff = (tiff: Uint8Array): NeededExif => {
	const view = viewOf(tiff);
	const little = view.getUint16(0) === 0x4949;
	const main = directoryAt(view, view.getUint32(4, little), little);
	const turn = main.get(ORIENTATION);
	const orientation = turn ? view.getUint16(turn.at, little) : 1;
	const camera = main.get(EXIF_DIRECTORY);
	const note =
		camera &&
		directoryAt(view, view.getUint32(camera.at, little), little).get(
			MAKER_NOTE,
		);
	const noteAt = note ? view.getUint32(note.at, little) : 0;
	return {
		orientation: orientation >= 1 && orientation <= 8 ? orientation : 1,
		apple: note
			? appleHeadroomOf(tiff.subarray(noteAt, noteAt + note.count))
			: null,
	};
};

export const neededExif = (exif: Uint8Array | undefined): NeededExif => {
	if (exif)
		try {
			return readTiff(
				startsWith(exif, EXIF_PREFIX)
					? exif.subarray(EXIF_PREFIX.length)
					: exif,
			);
		} catch (error) {
			if (!(error instanceof RangeError)) throw error;
		}
	return { orientation: 1, apple: null };
};

const entry = (tag: number, type: number, count: number, value: Uint8Array) =>
	concat(u16(tag, type), u32(count), value);

const appleNote = ({ headroom, gain }: AppleHeadroom) => {
	const values = APPLE_NOTE.length + 4 + 2 + 2 * 12 + 4;
	return concat(
		text(APPLE_NOTE),
		u16(1),
		text("MM"),
		u16(2),
		entry(HDR_HEADROOM, RATIONAL, 1, u32(values)),
		entry(HDR_GAIN, RATIONAL, 1, u32(values + 8)),
		u32(0),
		headroom,
		gain,
	);
};

export const minimalExif = ({ orientation, apple }: NeededExif) => {
	const note = apple ? appleNote(apple) : null;
	const count = Number(orientation !== 1) + Number(note !== null);
	if (!count) return null;
	const camera = 8 + 2 + count * 12 + 4;
	return concat(
		text("MM"),
		u16(42),
		u32(8),
		u16(count),
		orientation === 1
			? text("")
			: entry(ORIENTATION, SHORT, 1, u16(orientation, 0)),
		note ? entry(EXIF_DIRECTORY, LONG, 1, u32(camera)) : text(""),
		u32(0),
		note
			? concat(
					u16(1),
					entry(MAKER_NOTE, UNDEFINED, note.length, u32(camera + 18)),
					u32(0),
					note,
				)
			: text(""),
	);
};
