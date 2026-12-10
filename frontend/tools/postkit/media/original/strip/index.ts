import { ascii, viewOf } from "./bytes";
import { stripGif } from "./gif";
import { stripHeif } from "./heif";
import { stripJpeg } from "./jpeg";
import { PNG_SIGNATURE, stripPng } from "./png";
import { OriginalRefused } from "./refused";
import { stripTiff } from "./tiff";
import { stripWebp } from "./webp";

type Rewrite = (bytes: Uint8Array) => Uint8Array;

const READERS: [(bytes: Uint8Array) => boolean, Rewrite][] = [
	[(b) => viewOf(b).getUint16(0) === 0xffd8, stripJpeg],
	[(b) => Buffer.from(PNG_SIGNATURE).equals(b.subarray(0, 8)), stripPng],
	[(b) => ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 12) === "WEBP", stripWebp],
	[(b) => /^GIF8[79]a/.test(ascii(b, 0, 6)), stripGif],
	[(b) => ascii(b, 4, 8) === "ftyp", stripHeif],
	[(b) => /^(II\*\0|MM\0\*)/.test(ascii(b, 0, 4)), stripTiff],
];

export const stripBytes = (bytes: Uint8Array): Uint8Array => {
	const rewrite =
		bytes.length > 16 && READERS.find(([matches]) => matches(bytes))?.[1];
	if (!rewrite)
		throw new OriginalRefused(
			"This isn't a picture file that Postkit can read.",
		);
	try {
		return rewrite(bytes);
	} catch (error) {
		if (error instanceof OriginalRefused) throw error;
		throw new OriginalRefused(
			`This picture file is damaged or unusual, so Postkit can't clean it (${error instanceof Error ? error.message : String(error)}).`,
		);
	}
};
