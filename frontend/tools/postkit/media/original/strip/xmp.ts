import * as cheerio from "cheerio";
import { ascii, text } from "./bytes";

const RDF = "http://www.w3.org/1999/02/22-rdf-syntax-ns#";
const CONTAINER = "http://ns.google.com/photos/1.0/container/";
const HDRGM = "http://ns.adobe.com/hdr-gain-map/1.0/";

const GAIN_MAP_SPACES: Record<string, string> = {
	[HDRGM]: "hdrgm",
	"http://ns.apple.com/HDRGainMap/1.0/": "HDRGainMap",
	"http://ns.apple.com/pixeldatainfo/1.0/": "apdi",
};

export const GAIN_MAP_PREFIXES = Object.values(GAIN_MAP_SPACES);

const GAIN_MAP_TYPE = "urn:com:apple:photo:2020:aux:hdrgainmap";
const VALUE =
	/^(-?\d+(\.\d+)?([eE][+-]?\d+)?|True|False|urn:com:apple:photo:2020:aux:hdrgainmap)$/;

type Properties = Map<string, string[]>;

const wrap = (spaces: string, attributes: string, body: string) =>
	text(
		`<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="${RDF}"><rdf:Description rdf:about="" ${spaces}${attributes}>${body}</rdf:Description></rdf:RDF></x:xmpmeta>`,
	);

const packetOf = (xmp: Uint8Array) => {
	const source = Buffer.from(xmp).toString("utf8");
	const start = source.indexOf("<x:xmpmeta");
	const end = source.indexOf("</x:xmpmeta>");
	return start < 0 || end < 0 ? "" : source.slice(start, end + 12);
};

const prefixesOf = (packet: string) =>
	new Map(
		[...packet.matchAll(/xmlns:([\w-]+)\s*=\s*["']([^"']+)["']/g)].flatMap(
			([, prefix, uri]) =>
				GAIN_MAP_SPACES[uri] ? [[prefix, GAIN_MAP_SPACES[uri]] as const] : [],
		),
	);

export const gainMapProperties = (xmp: Uint8Array): Properties => {
	const packet = packetOf(xmp);
	const prefixes = prefixesOf(packet);
	const properties: Properties = new Map();
	const add = (qualified: string, values: string[]) => {
		const [prefix, name] = qualified.split(":");
		const known = prefixes.get(prefix);
		const tidy = values.map((value) => value.trim());
		if (known && name && tidy.length && tidy.every((v) => VALUE.test(v)))
			properties.set(`${known}:${name}`, tidy);
	};
	const $ = cheerio.load(packet, { xml: true });
	$("rdf\\:Description").each((_, element) => {
		for (const [name, value] of Object.entries(element.attribs))
			add(name, [value]);
		$(element)
			.children()
			.each((__, child) => {
				const items = $(child).find("rdf\\:li");
				add(
					child.tagName,
					items.length
						? items.toArray().map((item) => $(item).text())
						: [$(child).text()],
				);
			});
	});
	return properties;
};

export const describesGainMap = (properties: Properties) =>
	properties.has("hdrgm:GainMapMax") ||
	properties.has("HDRGainMap:HDRGainMapVersion") ||
	properties.get("apdi:AuxiliaryImageType")?.[0] === GAIN_MAP_TYPE;

export const lacksHeadroom = (properties: Properties) =>
	properties.has("HDRGainMap:HDRGainMapVersion") &&
	!properties.has("HDRGainMap:HDRGainMapHeadroom");

export const gainMapPacket = (properties: Properties) => {
	const spaces = Object.entries(GAIN_MAP_SPACES)
		.filter(([, prefix]) =>
			[...properties.keys()].some((name) => name.startsWith(`${prefix}:`)),
		)
		.map(([uri, prefix]) => `xmlns:${prefix}="${uri}"`)
		.join(" ");
	const body = [...properties]
		.map(([name, values]) =>
			values.length === 1
				? `<${name}>${values[0]}</${name}>`
				: `<${name}><rdf:Seq>${values.map((value) => `<rdf:li>${value}</rdf:li>`).join("")}</rdf:Seq></${name}>`,
		)
		.join("");
	return wrap(spaces, "", body);
};

export const announcesUltraHdr = (xmp: Uint8Array) =>
	ascii(xmp).includes(CONTAINER) && gainMapProperties(xmp).has("hdrgm:Version");

const containerItem = (semantic: string, length = "") =>
	`<rdf:li rdf:parseType="Resource"><Container:Item Item:Semantic="${semantic}" Item:Mime="image/jpeg"${length}/></rdf:li>`;

export const ultraHdrPacket = (gainMapLength: number) =>
	wrap(
		`xmlns:hdrgm="${HDRGM}" xmlns:Container="${CONTAINER}" xmlns:Item="${CONTAINER}item/"`,
		' hdrgm:Version="1.0"',
		`<Container:Directory><rdf:Seq>${containerItem("Primary")}${containerItem("GainMap", ` Item:Length="${gainMapLength}"`)}</rdf:Seq></Container:Directory>`,
	);
