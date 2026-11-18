import { Schema } from "prosemirror-model";
import { nodes } from "./nodes";
import { componentNodes } from "./components";
import { marks } from "./marks";

export const schema = new Schema({
	nodes: { ...nodes, ...componentNodes },
	marks,
});

export {
	componentNodeName,
	componentNames,
	hasSettings,
	isComponentBlock,
	isComponentNode,
	specForNode,
} from "./components";
