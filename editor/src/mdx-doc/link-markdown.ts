import type { Link, Root } from "mdast";
import type { Options } from "remark-stringify";

type Handle = NonNullable<NonNullable<Options["handlers"]>["link"]>;
type State = Parameters<Handle>[2];
type Parse = (text: string) => Root;

const LITERAL = /[\0- \u007F]/;
const NEVER_RAW = /[<>|]/;
const BRACKETS = /[[\]]/;

const linkIn = (parse: Parse, text: string): Link | null => {
	try {
		const [paragraph] = parse(text).children;
		if (paragraph?.type !== "paragraph" || paragraph.children.length !== 1)
			return null;
		const [link] = paragraph.children;
		return link?.type === "link" ? link : null;
	} catch {
		return null;
	}
};

const rawUrl = (url: string) => !LITERAL.test(url) && !NEVER_RAW.test(url);

const destination = (parse: Parse, node: Link, state: State) => {
	if (
		node.url &&
		rawUrl(node.url) &&
		linkIn(parse, `[x](${node.url})`)?.url === node.url
	)
		return node.url;
	const literal = (!node.url && !!node.title) || LITERAL.test(node.url);
	const exit = state.enter(literal ? "destinationLiteral" : "destinationRaw");
	const text = literal
		? `<${state.safe(node.url, { before: "<", after: ">" })}>`
		: state.safe(node.url, { before: "](", after: node.title ? " " : ")" });
	exit();
	return text;
};

const isUrlText = (node: Link) => {
	const [only] = node.children;
	return (
		node.children.length === 1 &&
		only?.type === "text" &&
		only.value === node.url
	);
};

const rawLabel = (parse: Parse, node: Link, target: string) => {
	if (!isUrlText(node) || !rawUrl(node.url) || BRACKETS.test(node.url))
		return false;
	const link = linkIn(parse, `[${node.url}](${target})`);
	return !!link && link.url === node.url && isUrlText(link);
};

export const linkHandler =
	(parse: Parse): Handle =>
	(node: Link, _parent, state, info) => {
		const quote = state.options.quote ?? '"';
		const tracker = state.createTracker(info);
		const exit = state.enter("link");
		const target = destination(parse, node, state);
		let value = tracker.move("[");
		const label = state.enter("label");
		value += tracker.move(
			rawLabel(parse, node, target)
				? node.url
				: state.containerPhrasing(node, {
						before: value,
						after: "](",
						...tracker.current(),
					}),
		);
		label();
		value += tracker.move(`](${target}`);
		if (node.title) {
			const title = state.enter(
				quote === '"' ? "titleQuote" : "titleApostrophe",
			);
			value += tracker.move(` ${quote}`);
			value += tracker.move(
				state.safe(node.title, {
					before: value,
					after: quote,
					...tracker.current(),
				}),
			);
			value += tracker.move(quote);
			title();
		}
		value += tracker.move(")");
		exit();
		return value;
	};
