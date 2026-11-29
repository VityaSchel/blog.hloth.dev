import { closeHistory } from "prosemirror-history";
import {
	PluginKey,
	TextSelection,
	type EditorState,
	type Transaction,
} from "prosemirror-state";
import type { ResolvedPos } from "prosemirror-model";
import { embedService } from "blog.hloth.dev-shared/src/embed-services";
import { componentNodeName, schema } from "../mdx-doc/schema";
import { parseLink } from "./url-check";
import { NESTABLE, planInsertPosition } from "./insert-plan";
import { selectBlock } from "./blocks";

export type PasteChoice = "link" | "embed" | "card";
export type PastedUrl = {
	from: number;
	to: number;
	url: string;
	choices: PasteChoice[];
};

export const pasteUrlKey = new PluginKey<PastedUrl | null>("pasteUrl");

const BLOCKS: Record<Exclude<PasteChoice, "link">, string> = {
	embed: "Embed",
	card: "RichLink",
};

export const pastedUrl = (text: string | undefined) => parseLink(text ?? "");

const linkable = ($from: ResolvedPos) =>
	$from.parent.inlineContent &&
	!$from.parent.type.spec.code &&
	$from.parent.type.allowsMarkType(schema.marks.link) &&
	!schema.marks.code.isInSet($from.marks());

const blockRoom = ($from: ResolvedPos) => {
	if ($from.parent.type !== schema.nodes.paragraph) return false;
	for (let depth = 1; depth < $from.depth; depth += 1)
		if (!NESTABLE.has($from.node(depth).type.name)) return false;
	return true;
};

const X_POST = /^\/\w+\/status\/\d+(?:\/|$)/;

export const offeredEmbed = (url: string) => {
	const service = embedService(url);
	if (service !== "Twitter") return service;
	return X_POST.test(new URL(url).pathname) ? service : null;
};

export const pasteChoices = ($from: ResolvedPos, url: string) => {
	if (!blockRoom($from)) return ["link"] satisfies PasteChoice[];
	const choices: PasteChoice[] = ["link", "card"];
	if (offeredEmbed(url)) choices.splice(1, 0, "embed");
	return choices;
};

export const linkPaste = (state: EditorState, url: string) => {
	const { selection, storedMarks } = state;
	if (!selection.empty || !linkable(selection.$from)) return null;
	const current = storedMarks ?? selection.$from.marks();
	if (schema.marks.link.isInSet(current)) return null;
	const link = schema.marks.link.create({ url, title: null });
	const marks = link.addToSet(current);
	const { from } = selection;
	const to = from + url.length;
	const choices = pasteChoices(selection.$from, url);
	const tr = state.tr.insert(from, schema.text(url, marks));
	tr.setSelection(TextSelection.create(tr.doc, to));
	tr.setMeta(
		pasteUrlKey,
		choices.length > 1 ? { from, to, url, choices } : null,
	);
	return closeHistory(tr.setMeta("uiEvent", "paste")).scrollIntoView();
};

export const urlBlock = (choice: Exclude<PasteChoice, "link">, url: string) => {
	const name = BLOCKS[choice];
	return schema.nodes[componentNodeName(name)].create({
		name,
		attributes: [{ kind: "string", name: "url", value: url }],
	});
};

const blockPlan = (
	state: EditorState,
	paste: PastedUrl,
	choice: PasteChoice,
) => {
	if (choice === "link") return null;
	const node = urlBlock(choice, paste.url);
	const origin = {
		pos: state.doc.resolve(paste.from).before(),
		slash: { from: paste.from, to: paste.to },
	};
	const plan = planInsertPosition(state, origin, node.type, "top");
	return plan && { node, plan };
};

export const replacesParagraph = (state: EditorState, paste: PastedUrl) => {
	const planned = blockPlan(state, paste, "card");
	return !!planned && planned.plan.from !== planned.plan.to;
};

export const applyPaste = (
	state: EditorState,
	paste: PastedUrl,
	choice: PasteChoice,
): Transaction | null => {
	const tr = state.tr.setMeta(pasteUrlKey, null);
	if (choice === "link") return tr;
	const planned = blockPlan(state, paste, choice);
	if (!planned) return null;
	const { node, plan } = planned;
	tr.delete(paste.from, paste.to);
	const at = tr.mapping.map(plan.from, -1);
	tr.replaceWith(at, Math.max(at, tr.mapping.map(plan.to, 1)), node);
	tr.setSelection(selectBlock(tr.doc, at, node));
	return closeHistory(tr).scrollIntoView();
};

export const keepPaste = (paste: PastedUrl, tr: Transaction) => {
	if (tr.docChanged && !tr.getMeta("appendedTransaction")) return null;
	const from = tr.mapping.map(paste.from, 1);
	const to = tr.mapping.map(paste.to, -1);
	const { selection } = tr;
	if (to - from !== paste.url.length) return null;
	if (!selection.empty || selection.head !== to) return null;
	return from === paste.from && to === paste.to
		? paste
		: { ...paste, from, to };
};
