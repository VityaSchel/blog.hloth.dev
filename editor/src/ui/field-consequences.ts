import type { PropSpec } from "blog.hloth.dev-shared/src/component-specs";
import type { AttributeInput } from "../mdx-doc/attributes";

export type FieldChange = [name: string, input: AttributeInput];

export const fieldConsequences =
	(props: PropSpec[]) =>
	([name, input]: FieldChange): FieldChange[] => {
		const prop = props.find((candidate) => candidate.name === name);
		const turnsOn =
			input !== null &&
			!(input.kind === "expression" && input.value === "false");
		const related: FieldChange[] = [];
		if (prop && "excludes" in prop && prop.excludes && input !== null)
			related.push([prop.excludes, null]);
		if (prop?.kind === "boolean" && prop.requires && turnsOn)
			related.push([prop.requires, { kind: "boolean" }]);
		if (!turnsOn)
			for (const other of props)
				if (other.kind === "boolean" && other.requires === name)
					related.push([other.name, null]);
		return related;
	};
