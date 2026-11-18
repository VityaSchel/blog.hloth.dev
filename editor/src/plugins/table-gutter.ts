import { Plugin, PluginKey } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";
import type { Node as PmNode } from "prosemirror-model";
import { schema } from "../mdx-doc/schema";
import { measureTable, tablesIn, type TableDom } from "../chrome/table-hover";
import { planRoom, settledRoom } from "../chrome/table-room";
import { tableScroller } from "../chrome/table-scroll";

type Room = { pos: number; room: number };

const GUTTER_ATTRIBUTE = "data-postkit-scroll-gutter";
const NATURAL_ATTRIBUTE = "data-postkit-table-natural";

const gutterKey = new PluginKey<Room[]>("table-scroll-gutter");

const overflows = (table: HTMLElement) => {
	const scroller = tableScroller(table);
	return scroller.scrollWidth > scroller.clientWidth;
};

const naturalPlans = (view: EditorView, tables: TableDom[], roomy: boolean) => {
	const root = document.documentElement;
	const scrollers = tables.map(({ table }) => tableScroller(table));
	const offsets = scrollers.map((scroller) => scroller.scrollLeft);
	if (roomy) root.setAttribute(NATURAL_ATTRIBUTE, "");
	try {
		return tables.map(({ pos, node, table }) =>
			planRoom(measureTable(view, table, pos, node), overflows(table)),
		);
	} finally {
		if (roomy) {
			root.removeAttribute(NATURAL_ATTRIBUTE);
			scrollers.forEach((scroller, index) => {
				if (scroller.scrollLeft !== offsets[index])
					scroller.scrollLeft = offsets[index];
			});
		}
	}
};

const measureRooms = (view: EditorView, current: Room[]) => {
	const applied = new Map(current.map(({ pos, room }) => [pos, room]));
	const tables = tablesIn(view);
	const scrolls = tables.map(({ table }) => overflows(table));
	const plans = naturalPlans(view, tables, current.length > 0);
	return tables
		.map(({ pos }, index) => ({
			pos,
			room: settledRoom(plans[index], applied.get(pos) ?? 0, scrolls[index]),
		}))
		.filter(({ room }) => room > 0);
};

const decorate = (doc: PmNode, rooms: Room[]) =>
	DecorationSet.create(
		doc,
		rooms.flatMap(({ pos, room }) => {
			const node = doc.nodeAt(pos);
			return node?.type === schema.nodes.table
				? [
						Decoration.node(pos, pos + node.nodeSize, {
							[GUTTER_ATTRIBUTE]: "",
							style: `--postkit-scroll-gutter: ${room}px`,
						}),
					]
				: [];
		}),
	);

const sameRooms = (a: Room[], b: Room[]) =>
	a.length === b.length &&
	a.every(
		(value, index) =>
			value.pos === b[index].pos && value.room === b[index].room,
	);

export const tableScrollGutter = () =>
	new Plugin<Room[]>({
		key: gutterKey,
		state: {
			init: () => [],
			apply: (tr, rooms) => {
				const measured = tr.getMeta(gutterKey) as Room[] | undefined;
				if (measured) return measured;
				if (!tr.docChanged) return rooms;
				return rooms.flatMap(({ pos, room }) => {
					const result = tr.mapping.mapResult(pos);
					return result.deleted ? [] : [{ pos: result.pos, room }];
				});
			},
		},
		props: {
			decorations: (state) =>
				decorate(state.doc, gutterKey.getState(state) ?? []),
		},
		view: (view) => {
			let frame = 0;
			const measure = () => {
				frame = 0;
				const current = gutterKey.getState(view.state) ?? [];
				const next = measureRooms(view, current);
				if (sameRooms(next, current)) return;
				view.dispatch(
					view.state.tr.setMeta(gutterKey, next).setMeta("addToHistory", false),
				);
			};
			const schedule = () => {
				frame ||= requestAnimationFrame(measure);
			};
			window.addEventListener("resize", schedule);
			schedule();
			return {
				update: (next, previous) => {
					if (next.state.doc !== previous.doc) schedule();
				},
				destroy: () => {
					cancelAnimationFrame(frame);
					window.removeEventListener("resize", schedule);
				},
			};
		},
	});
