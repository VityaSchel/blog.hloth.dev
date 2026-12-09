import { describe, expect, test } from "bun:test";
import { stripArguments } from "./strip";
import { stemOf } from "./formats";

const IPHONE = {
	SourceFile: "IMG_1223.jpg",
	"File:System:FileName": "IMG_1223.jpg",
	"EXIF:IFD0:Make": "Apple",
	"EXIF:IFD0:Model": "iPhone 15 Pro Max",
	"EXIF:IFD0:Orientation": "Rotate 90 CW",
	"EXIF:IFD0:HostComputer": "iPhone 15 Pro Max",
	"EXIF:ExifIFD:FNumber": 1.8,
	"EXIF:ExifIFD:ISO": 250,
	"EXIF:ExifIFD:ExposureTime": "1/33",
	"EXIF:ExifIFD:DateTimeOriginal": "2024:05:06 07:08:09",
	"EXIF:ExifIFD:LensModel": "iPhone 15 Pro Max back camera",
	"EXIF:ExifIFD:BodySerialNumber": "F2LXXXX",
	"EXIF:ExifIFD:OwnerName": "Private Person",
	"EXIF:GPS:GPSLatitude": "48 deg 51' 30.24\" N",
	"EXIF:IFD1:ThumbnailImage": "(Binary data 9000 bytes)",
	"MakerNotes:Apple:RunTimeFlags": "Valid",
	"MakerNotes:Apple:HDRHeadroom": 1.01,
	"MakerNotes:Samsung:TimeStamp": "2023:10:31 21:28:15",
	"MakerNotes:Samsung:MCCData": "Poland (260)",
	"XMP:XMP-x:XMPToolkit": "XMP Core 6.0.0",
	"XMP:XMP-xmp:CreatorTool": "17.1",
	"XMP:XMP-mwg-rs:RegionType": "Face",
	"XMP:XMP-hdrgm:Version": "1.0",
	"MPF:MPImage2:MPImageType": "Undefined",
	"ICC_Profile:ICC-header:DeviceModel": "",
	"ICC_Profile:ICC_Profile:ProfileDescription": "Display P3",
	"IPTC:IPTC:By-line": "Private Person",
	"Composite:Composite:GPSPosition": "48 deg N, 2 deg E",
	"PNG:Author": "Private Person",
	"File:Comment": "Photo by Private Person",
	"PNG:ImageWidth": 320,
};

describe("stripArguments", () => {
	const args = stripArguments(IPHONE);

	test("removes location, identity, dates and camera names", () => {
		expect(args).toEqual(
			expect.arrayContaining([
				"-IFD0:Make=",
				"-IFD0:Model=",
				"-IFD0:HostComputer=",
				"-ExifIFD:ExposureTime=",
				"-ExifIFD:DateTimeOriginal=",
				"-ExifIFD:LensModel=",
				"-ExifIFD:BodySerialNumber=",
				"-ExifIFD:OwnerName=",
				"-GPS:all=",
				"-IFD1:all=",
				"-MakerNotes:all=",
				"-Trailer:all=",
				"-XMP-xmp:all=",
				"-XMP-mwg-rs:all=",
				"-IPTC:all=",
				"-PNG:Author=",
				"-File:Comment=",
			]),
		);
	});

	test("keeps orientation, capture settings, the profile, gain maps and HDR XMP", () => {
		const kept = [
			"Orientation",
			"FNumber",
			"ISO",
			"ICC",
			"MPF",
			"MPImage",
			"hdrgm",
			"XMP-x:",
			"Composite",
			"ImageWidth",
		];
		for (const name of kept)
			expect(args.filter((argument) => argument.includes(name))).toEqual([]);
	});

	test("asks exiftool for each deletion once", () => {
		expect(new Set(args).size).toBe(args.length);
	});
});

describe("stemOf", () => {
	test("reads the stem of a post-local specifier", () => {
		expect(stemOf("./a47d9fb733594a52.avif")).toBe("a47d9fb733594a52");
		expect(stemOf("./a47d9fb733594a52-original.jpg?url&no-inline")).toBe(
			"a47d9fb733594a52-original",
		);
		expect(stemOf("./")).toBeNull();
	});
});
