<script lang="ts">
	import type { PropSpec } from "blog.hloth.dev-shared/src/component-specs";
	import type {
		AttributeInput,
		JsxAttribute,
	} from "../../../mdx-doc/attributes";
	import type { FieldChange } from "../../field-consequences";
	import type { HistoryHost } from "./field-draft.svelte";
	import { fieldCopy, missingValue } from "./field-copy";
	import { CODE_NOTE, textSession } from "./text-session";
	import { altHint } from "./alt-hint";
	import InspectorField from "../../InspectorField.svelte";
	import TextField from "./TextField.svelte";
	import ProseField from "./ProseField.svelte";
	import SwitchField from "./SwitchField.svelte";

	type Props = {
		component: string;
		prop: PropSpec;
		attribute: JsxAttribute | undefined;
		checked: boolean;
		fallback: boolean;
		slug: string;
		headroom?: number | null;
		video?: string;
		history?: () => HistoryHost | undefined;
		onchange: (changes: FieldChange[], host?: HistoryHost) => void;
	};
	const {
		component,
		prop,
		attribute,
		checked,
		fallback,
		slug,
		headroom = null,
		video,
		history,
		onchange,
	}: Props = $props();

	const id = $derived(`postkit-field-${prop.name}`);
	const copy = $derived(fieldCopy(component, prop));
	const text = $derived(
		attribute && "value" in attribute ? attribute.value : "",
	);
	const required = $derived(prop.kind === "string" && prop.required);
	const allowEmpty = $derived(prop.kind === "string" && prop.allowEmpty);

	const textInput = (value: string): AttributeInput =>
		value
			? { kind: "string", value }
			: required
				? { kind: "string", value: "" }
				: null;

	const validate = (value: string) =>
		!value && required && !allowEmpty ? missingValue(component, prop) : null;

	const commitText = (value: string, host?: HistoryHost) =>
		onchange([[prop.name, textInput(value)]], host);

	const alt = textSession(
		() => attribute,
		() => Boolean(required),
	);
	const altText = $derived(alt.read(attribute));
	const commitAlt = (value: string, host?: HistoryHost) =>
		onchange([[prop.name, alt.input(value)]], host);

	const toggle = (next: boolean) =>
		onchange([
			[
				prop.name,
				next === fallback
					? null
					: next
						? { kind: "boolean" }
						: { kind: "expression", value: "false" },
			],
		]);
</script>

{#if prop.kind === "string" && prop.name === "alt"}
	<ProseField
		{id}
		label={copy.label}
		value={altText.value}
		disabled={altText.code}
		multiline
		description={altText.code ? CODE_NOTE : altHint(copy.description)}
		placeholder={copy.placeholder}
		emptyWarning={allowEmpty ? copy.emptyWarning : undefined}
		{validate}
		{history}
		onfocus={alt.open}
		onblur={alt.close}
		oncommit={commitAlt}
	/>
{:else if prop.kind === "string"}
	<TextField
		{id}
		label={copy.label}
		value={text}
		description={copy.description}
		placeholder={copy.placeholder}
		{validate}
		{history}
		oncommit={commitText}
	/>
{:else if prop.kind === "boolean"}
	<SwitchField
		{id}
		label={copy.label}
		{checked}
		description={copy.description}
		onchange={toggle}
	/>
{:else}
	<InspectorField
		{prop}
		{attribute}
		{slug}
		{headroom}
		{video}
		onchange={(changes) => onchange(changes)}
	/>
{/if}
