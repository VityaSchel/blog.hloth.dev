import CoreGraphics
import Foundation
import ImageIO

let sdrWhiteNits = 203.0
let usage =
	"usage: hdr-pair probe <image> | hdr-pair pair <image> <base.png> <alternate.png> [width] | hdr-pair sdr <image> <out.png>"

func fail(_ message: String, code: Int32) -> Never {
	FileHandle.standardError.write(Data((message + "\n").utf8))
	exit(code)
}

func openSource(_ path: String) -> CGImageSource {
	guard let source = CGImageSourceCreateWithURL(URL(fileURLWithPath: path) as CFURL, nil),
		CGImageSourceGetCount(source) > 0
	else { fail("unsupported: \(path)", code: 2) }
	return source
}

func orientedSize(_ source: CGImageSource) -> (width: Int, height: Int) {
	let properties = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any] ?? [:]
	let width = properties[kCGImagePropertyPixelWidth] as? Int ?? 0
	let height = properties[kCGImagePropertyPixelHeight] as? Int ?? 0
	let orientation = properties[kCGImagePropertyOrientation] as? Int ?? 1
	return orientation >= 5 ? (height, width) : (width, height)
}

func decode(_ source: CGImageSource, _ request: CFString, maxPixelSize: Int) -> CGImage? {
	let options: [CFString: Any] = [
		kCGImageSourceDecodeRequest: request,
		kCGImageSourceCreateThumbnailWithTransform: true,
		kCGImageSourceCreateThumbnailFromImageAlways: true,
		kCGImageSourceThumbnailMaxPixelSize: maxPixelSize,
	]
	return CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary)
}

func headroomOf(_ source: CGImageSource) -> Float {
	guard let preview = decode(source, kCGImageSourceDecodeToHDR, maxPixelSize: 256) else { return 0 }
	return preview.contentHeadroom
}

func withoutChunk(_ png: Data, named name: String) -> Data {
	var output = png.prefix(8)
	var offset = 8
	while offset + 12 <= png.count {
		let length = png[offset..<offset + 4].reduce(0) { $0 << 8 | Int($1) }
		let end = min(offset + 12 + length, png.count)
		if String(decoding: png[offset + 4..<offset + 8], as: UTF8.self) != name {
			output.append(png[offset..<end])
		}
		offset = end
	}
	return output
}

func writePNG(_ image: CGImage, to path: String) {
	let encoded = NSMutableData()
	guard
		let destination = CGImageDestinationCreateWithData(encoded as CFMutableData, "public.png" as CFString, 1, nil)
	else { fail("cannot create \(path)", code: 1) }
	CGImageDestinationAddImage(destination, image, nil)
	guard CGImageDestinationFinalize(destination) else { fail("cannot encode \(path)", code: 1) }
	do {
		try withoutChunk(encoded as Data, named: "eXIf").write(to: URL(fileURLWithPath: path))
	} catch { fail("cannot write \(path)", code: 1) }
}

func draw(_ image: CGImage, into context: CGContext) {
	context.interpolationQuality = .high
	context.draw(image, in: CGRect(x: 0, y: 0, width: context.width, height: context.height))
}

func hasAlpha(_ image: CGImage) -> Bool {
	![.none, .noneSkipFirst, .noneSkipLast].contains(image.alphaInfo)
}

func renderSDR(_ image: CGImage, width: Int, height: Int, alpha: Bool = false) -> CGImage {
	let space = CGColorSpace(name: CGColorSpace.displayP3)!
	let info = alpha ? CGImageAlphaInfo.premultipliedLast : CGImageAlphaInfo.noneSkipLast
	let context = CGContext(
		data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: 0, space: space,
		bitmapInfo: info.rawValue)!
	draw(image, into: context)
	return context.makeImage()!
}

func pq(_ linear: Float) -> UInt16 {
	let (m1, m2, c1, c2, c3) = (0.1593017578125, 78.84375, 0.8359375, 18.8515625, 18.6875)
	let power = pow(min(max(Double(linear) * sdrWhiteNits / 10000, 0), 1), m1)
	return UInt16((pow((c1 + c2 * power) / (1 + c3 * power), m2) * 65535).rounded())
}

func renderPQ(_ image: CGImage, width: Int, height: Int) -> CGImage {
	let bitmapInfo =
		CGImageAlphaInfo.premultipliedLast.rawValue | CGBitmapInfo.floatComponents.rawValue
		| CGBitmapInfo.byteOrder32Little.rawValue
	let context = CGContext(
		data: nil, width: width, height: height, bitsPerComponent: 32, bytesPerRow: width * 16,
		space: CGColorSpace(name: CGColorSpace.extendedLinearDisplayP3)!, bitmapInfo: bitmapInfo)!
	_ = context.setEDRTargetHeadroom(0)
	draw(image, into: context)
	let linear = context.data!.assumingMemoryBound(to: Float.self)
	var encoded = [UInt16](repeating: 0, count: width * height * 3)
	for index in 0..<(width * height) {
		for channel in 0..<3 { encoded[index * 3 + channel] = pq(linear[index * 4 + channel]).bigEndian }
	}
	let provider = CGDataProvider(data: Data(bytes: encoded, count: encoded.count * 2) as CFData)!
	return CGImage(
		width: width, height: height, bitsPerComponent: 16, bitsPerPixel: 48, bytesPerRow: width * 6,
		space: CGColorSpace(name: CGColorSpace.displayP3_PQ)!,
		bitmapInfo: CGBitmapInfo(rawValue: CGImageAlphaInfo.none.rawValue | CGBitmapInfo.byteOrder16Big.rawValue),
		provider: provider, decode: nil, shouldInterpolate: false, intent: .defaultIntent)!
}

func report(width: Int, height: Int, headroom: Float) {
	print("{\"width\":\(width),\"height\":\(height),\"headroom\":\(headroom)}")
}

func probe(_ path: String) {
	let source = openSource(path)
	let size = orientedSize(source)
	report(width: size.width, height: size.height, headroom: headroomOf(source))
}

func pair(_ path: String, base: String, alternate: String, width requested: Int?) {
	let source = openSource(path)
	let size = orientedSize(source)
	let width = min(requested ?? size.width, size.width)
	let height = max(1, Int((Double(size.height) * Double(width) / Double(size.width)).rounded()))
	let longest = Int((Double(max(width, height)) * 1.02).rounded(.up))
	guard let sdr = decode(source, kCGImageSourceDecodeToSDR, maxPixelSize: longest),
		let hdr = decode(source, kCGImageSourceDecodeToHDR, maxPixelSize: longest),
		hdr.contentHeadroom > 1
	else { fail("no gain map decode: \(path)", code: 3) }
	writePNG(renderSDR(sdr, width: width, height: height), to: base)
	writePNG(renderPQ(hdr, width: width, height: height), to: alternate)
	report(width: width, height: height, headroom: hdr.contentHeadroom)
}

func sdr(_ path: String, output: String) {
	let source = openSource(path)
	let size = orientedSize(source)
	guard let image = decode(source, kCGImageSourceDecodeToSDR, maxPixelSize: max(size.width, size.height))
	else { fail("cannot decode: \(path)", code: 3) }
	writePNG(renderSDR(image, width: size.width, height: size.height, alpha: hasAlpha(image)), to: output)
	report(width: size.width, height: size.height, headroom: 1)
}

let arguments = CommandLine.arguments
switch arguments.count > 1 ? arguments[1] : "" {
case "probe" where arguments.count == 3:
	probe(arguments[2])
case "sdr" where arguments.count == 4:
	sdr(arguments[2], output: arguments[3])
case "pair" where arguments.count == 5 || arguments.count == 6:
	pair(arguments[2], base: arguments[3], alternate: arguments[4], width: arguments.count == 6 ? Int(arguments[5]) : nil)
default:
	fail(usage, code: 64)
}
