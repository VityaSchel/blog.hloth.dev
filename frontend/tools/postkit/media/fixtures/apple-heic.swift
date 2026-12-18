import CoreGraphics
import Foundation
import ImageIO

let arguments = CommandLine.arguments
guard arguments.count == 3 else {
	FileHandle.standardError.write(Data("usage: apple-heic <gain-map.jpg> <out.heic>\n".utf8))
	exit(64)
}
let source = CGImageSourceCreateWithURL(URL(fileURLWithPath: arguments[1]) as CFURL, nil)!
let properties = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any] ?? [:]
let fullWidth = properties[kCGImagePropertyPixelWidth] as? Int ?? 0
let fullHeight = properties[kCGImagePropertyPixelHeight] as? Int ?? 0
let (width, height) = (fullWidth / 2, fullHeight / 2)

func linear(_ request: CFString) -> (pixels: [Float], headroom: Float) {
	let options: [CFString: Any] = [
		kCGImageSourceDecodeRequest: request,
		kCGImageSourceCreateThumbnailFromImageAlways: true,
		kCGImageSourceThumbnailMaxPixelSize: max(width, height),
	]
	let image = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary)!
	let bitmapInfo =
		CGImageAlphaInfo.premultipliedLast.rawValue | CGBitmapInfo.floatComponents.rawValue
		| CGBitmapInfo.byteOrder32Little.rawValue
	let context = CGContext(
		data: nil, width: width, height: height, bitsPerComponent: 32, bytesPerRow: width * 16,
		space: CGColorSpace(name: CGColorSpace.extendedLinearDisplayP3)!, bitmapInfo: bitmapInfo)!
	_ = context.setEDRTargetHeadroom(0)
	context.draw(image, in: CGRect(x: 0, y: 0, width: width, height: height))
	let data = context.data!.assumingMemoryBound(to: Float.self)
	return (Array(UnsafeBufferPointer(start: data, count: width * height * 4)), image.contentHeadroom)
}

func luminance(_ pixels: [Float], _ index: Int) -> Float {
	0.2290 * pixels[index * 4] + 0.6917 * pixels[index * 4 + 1] + 0.0793 * pixels[index * 4 + 2]
}

func srgb(_ value: Float) -> Float {
	value <= 0.0031308 ? 12.92 * value : 1.055 * pow(value, 1 / 2.4) - 0.055
}

let sdr = linear(kCGImageSourceDecodeToSDR)
let hdr = linear(kCGImageSourceDecodeToHDR)
var gainMap = [UInt8](repeating: 0, count: width * height)
for index in 0..<(width * height) {
	let ratio = luminance(hdr.pixels, index) / max(luminance(sdr.pixels, index), 1e-4)
	let gain = min(max((ratio - 1) / (hdr.headroom - 1), 0), 1)
	gainMap[index] = UInt8((srgb(gain) * 255).rounded())
}

let metadata = CGImageMetadataCreateMutable()
let namespace = "http://ns.apple.com/HDRGainMap/1.0/" as CFString
CGImageMetadataRegisterNamespaceForPrefix(metadata, namespace, "HDRGainMap" as CFString, nil)
CGImageMetadataSetValueWithPath(metadata, nil, "HDRGainMap:HDRGainMapVersion" as CFString, 131072 as CFNumber)
CGImageMetadataSetValueWithPath(
	metadata, nil, "HDRGainMap:HDRGainMapHeadroom" as CFString, Double(hdr.headroom) as CFNumber)
let description: [String: Int] = ["Width": width, "Height": height, "BytesPerRow": width, "PixelFormat": 1_278_226_488]
let auxiliary: [CFString: Any] = [
	kCGImageAuxiliaryDataInfoData: Data(gainMap) as CFData,
	kCGImageAuxiliaryDataInfoDataDescription: description as CFDictionary,
	kCGImageAuxiliaryDataInfoMetadata: metadata,
]
let destination = CGImageDestinationCreateWithURL(
	URL(fileURLWithPath: arguments[2]) as CFURL, "public.heic" as CFString, 1, nil)!
CGImageDestinationAddImageFromSource(destination, source, 0, nil)
CGImageDestinationAddAuxiliaryDataInfo(destination, kCGImageAuxiliaryDataTypeHDRGainMap, auxiliary as CFDictionary)
guard CGImageDestinationFinalize(destination) else { exit(1) }
