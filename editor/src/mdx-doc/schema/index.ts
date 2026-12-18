import { Schema } from "prosemirror-model";
import { nodes } from "./nodes";
import { componentNodes } from "./components";
import { marks } from "./marks";
import { inlineImageNodes } from "./inline-image";

export const schema = new Schema({
	nodes: { ...nodes, ...componentNodes, ...inlineImageNodes },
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
export {
	inlineImageSelected,
	inlineImageSpec,
	isInlineImage,
} from "./inline-image";
