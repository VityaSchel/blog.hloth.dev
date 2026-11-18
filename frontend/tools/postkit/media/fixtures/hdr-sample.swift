import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers

let arguments = CommandLine.arguments
guard arguments.count == 5, let longest = Int(arguments[3]) else {
	FileHandle.standardError.write(Data("usage: hdr-sample <gain-map image> <out> <longest side> <jpeg|heic>\n".utf8))
	exit(64)
}
guard let source = CGImageSourceCreateWithURL(URL(fileURLWithPath: arguments[1]) as CFURL, nil) else { exit(2) }
let options: [CFString: Any] = [
	kCGImageSourceDecodeRequest: kCGImageSourceDecodeToHDR,
	kCGImageSourceCreateThumbnailWithTransform: true,
	kCGImageSourceCreateThumbnailFromImageAlways: true,
	kCGImageSourceThumbnailMaxPixelSize: longest,
]
guard let image = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary), image.contentHeadroom > 1
else {
	FileHandle.standardError.write(Data("no HDR rendition in \(arguments[1])\n".utf8))
	exit(3)
}
let type = arguments[4] == "heic" ? UTType.heic.identifier : UTType.jpeg.identifier
guard let destination = CGImageDestinationCreateWithURL(URL(fileURLWithPath: arguments[2]) as CFURL, type as CFString, 1, nil)
else { exit(1) }
let properties: [CFString: Any] = [
	kCGImageDestinationEncodeRequest: kCGImageDestinationEncodeToISOGainmap,
	kCGImageDestinationLossyCompressionQuality: 0.85,
]
CGImageDestinationAddImage(destination, image, properties as CFDictionary)
exit(CGImageDestinationFinalize(destination) ? 0 : 1)
