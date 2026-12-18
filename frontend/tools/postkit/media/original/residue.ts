import { run } from "../toolchain";
import { GAIN_MAP_PREFIXES } from "./strip/xmp";

const list = (tags: string) => new Set(tags.split(" "));

const STRUCTURE: Record<string, Set<string>> = {
	File: list(
		"FileType FileTypeExtension MIMEType ExifByteOrder ImageWidth ImageHeight EncodingProcess BitsPerSample ColorComponents YCbCrSubSampling",
	),
	Composite: list("ImageSize Megapixels"),
	JFIF: list("JFIFVersion ResolutionUnit XResolution YResolution"),
	APP14: list("DCTEncodeVersion APP14Flags0 APP14Flags1 ColorTransform"),
	APP2: list("UniformResourceName"),
	PNG: list(
		"ImageWidth ImageHeight BitDepth ColorType Compression Filter Interlace Palette Transparency BackgroundColor SignificantBits Gamma SRGBRendering ProfileName WhitePointX WhitePointY RedX RedY GreenX GreenY BlueX BlueY AnimationFrames AnimationPlays",
	),
	"PNG-cICP": list(
		"ColorPrimaries TransferCharacteristics MatrixCoefficients VideoFullRangeFlag",
	),
	RIFF: list(
		"VP8Version ImageWidth ImageHeight HorizontalScale VerticalScale WebP_Flags AlphaIsUsed AlphaPreprocessing AlphaFiltering AlphaCompression AnimationLoopCount BackgroundColor FrameCount Duration",
	),
	GIF: list(
		"GIFVersion ImageWidth ImageHeight HasColorMap ColorResolutionDepth BitsPerPixel BackgroundColor PixelAspectRatio AnimationIterations FrameCount Duration TransparentColor",
	),
	QuickTime: list(
		"MajorBrand MinorVersion CompatibleBrands HandlerType HEVCConfigurationVersion GeneralProfileSpace GeneralTierFlag GeneralProfileIDC GenProfileCompatibilityFlags ConstraintIndicatorFlags GeneralLevelIDC MinSpatialSegmentationIDC ParallelismType ChromaFormat BitDepthLuma BitDepthChroma AverageFrameRate ConstantFrameRate NumTemporalLayers TemporalIDNested AV1ConfigurationVersion SeqProfile SeqLevelIdx0 SeqTier0 HighBitDepth TwelveBit ChromaSamplePosition InitialDelaySamples ImageSpatialExtent ImagePixelDepth PixelAspectRatio CleanAperture Rotation Mirroring AuxiliaryImageType ColorProfiles ColorPrimaries TransferCharacteristics MatrixCoefficients VideoFullRangeFlag MaxContentLightLevel MaxPicAverageLightLevel MediaData MediaDataSize MediaDataOffset Unknown_altr",
	),
	Meta: list("PrimaryItemReference MetaImageSize Unknown_idat"),
	MPF0: list("MPFVersion NumberOfImages"),
	IFD0: list("Orientation"),
	Apple: list("HDRHeadroom HDRGain"),
};

const TIFF_PICTURE = list(
	"SubfileType ImageWidth ImageHeight BitsPerSample Compression PhotometricInterpretation FillOrder StripOffsets SamplesPerPixel RowsPerStrip StripByteCounts PlanarConfiguration T4Options T6Options TransferFunction Predictor WhitePoint PrimaryChromaticities ColorMap TileWidth TileLength TileOffsets TileByteCounts ExtraSamples SampleFormat SMinSampleValue SMaxSampleValue JPEGTables YCbCrCoefficients YCbCrSubSampling YCbCrPositioning ReferenceBlackWhite PreviewImage PreviewImageStart PreviewImageLength",
);

const WHOLE_GROUP = new RegExp(
	`^(System|ExifTool|ICC[-_].*|MPImage\\d+|XMP-(${GAIN_MAP_PREFIXES.join("|")}|GContainer|HDRGainMap))$`,
);

const isAllowed = (key: string, tiff: boolean) => {
	if (key === "SourceFile") return true;
	const parts = key.replace(/^Doc[\d-]+:/, "").split(":");
	const tag = parts.at(-1) ?? "";
	const group = parts.length > 1 ? parts[0] : "";
	return (
		WHOLE_GROUP.test(group) ||
		(STRUCTURE[group]?.has(tag) ?? false) ||
		(tiff && group === "IFD0" && TIFF_PICTURE.has(tag))
	);
};

export const outsideAllowList = (record: Record<string, unknown>) => {
	const tiff = record["File:FileType"] === "TIFF";
	return Object.keys(record).filter((key) => !isAllowed(key, tiff));
};

export const residueOf = async (file: string): Promise<string[]> => {
	const { stdout, stderr, code } = await run([
		"exiftool",
		"-j",
		"-ee",
		"-G3:1",
		"-a",
		"-u",
		file,
	]);
	if (code !== 0) return [`exiftool: ${stderr.trim() || `exit ${code}`}`];
	return outsideAllowList(JSON.parse(stdout)[0] ?? {});
};
