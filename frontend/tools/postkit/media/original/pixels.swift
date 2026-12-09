import CoreGraphics
import CryptoKit
import Foundation
import ImageIO

let usage = "usage: pixels <image>"

func fail(_ message: String, code: Int32) -> Never {
	FileHandle.standardError.write(Data((message + "\n").utf8))
	exit(code)
}

func digest(_ data: Data?) -> String {
	guard let data else { return "" }
	return SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()
}

func pixels(_ image: CGImage) -> String {
	digest(image.dataProvider?.data as Data?)
}

func describe(_ image: CGImage) -> [String: Any] {
	[
		"width": image.width,
		"height": image.height,
		"bits": image.bitsPerPixel,
		"pixels": pixels(image),
		"icc": digest(image.colorSpace?.copyICCData() as Data?),
	]
}

func gainMap(_ source: CGImageSource, _ type: CFString) -> [String: Any]? {
	guard let info = CGImageSourceCopyAuxiliaryDataInfoAtIndex(source, 0, type) as? [CFString: Any]
	else { return nil }
	let data = info[kCGImageAuxiliaryDataInfoData] as? Data
	var xmp: Data?
	if let value = info[kCGImageAuxiliaryDataInfoMetadata] {
		xmp = CGImageMetadataCreateXMPData(value as! CGImageMetadata, nil) as Data?
	}
	return ["data": digest(data), "bytes": data?.count ?? 0, "metadata": digest(xmp)]
}

guard CommandLine.arguments.count == 2 else { fail(usage, code: 64) }
let url = URL(fileURLWithPath: CommandLine.arguments[1])
guard let source = CGImageSourceCreateWithURL(url as CFURL, nil), CGImageSourceGetCount(source) > 0
else { fail("unsupported: \(url.path)", code: 2) }
let properties = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any] ?? [:]
guard let image = CGImageSourceCreateImageAtIndex(source, 0, nil)
else { fail("undecodable: \(url.path)", code: 3) }
var report: [String: Any] = [
	"type": CGImageSourceGetType(source) as String? ?? "",
	"images": CGImageSourceGetCount(source),
	"orientation": properties[kCGImagePropertyOrientation] as? Int ?? 1,
	"image": describe(image),
]
if let apple = gainMap(source, kCGImageAuxiliaryDataTypeHDRGainMap) { report["appleGainMap"] = apple }
if let iso = gainMap(source, kCGImageAuxiliaryDataTypeISOGainMap) { report["isoGainMap"] = iso }
let hdrOptions = [kCGImageSourceDecodeRequest: kCGImageSourceDecodeToHDR] as CFDictionary
if let hdr = CGImageSourceCreateImageAtIndex(source, 0, hdrOptions) {
	var rendition = describe(hdr)
	rendition["headroom"] = hdr.contentHeadroom
	report["hdr"] = rendition
}
let json = try JSONSerialization.data(withJSONObject: report, options: [.sortedKeys])
FileHandle.standardOutput.write(json)
FileHandle.standardOutput.write(Data("\n".utf8))
