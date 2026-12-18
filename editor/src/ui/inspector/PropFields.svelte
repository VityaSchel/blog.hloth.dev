<script lang="ts">
	import type { EditorView } from "prosemirror-view";
	import type { PropSpec } from "blog.hloth.dev-shared/src/component-specs";
	import { withAttribute } from "../../mdx-doc/attributes";
	import {
		commitAttributes,
		targetAttributes,
		targetElement,
	} from "../../chrome/mark-anchor";
	import type { ComponentAnchor } from "../../chrome/anchors";
	import { renderedHeadroom, uploadedStops } from "../../media/client";
	import { cellMedia } from "../../nodeviews/gallery-cells";
	import { fieldConsequences, type FieldChange } from "../field-consequences";
	import type { HistoryHost } from "./fields/field-draft.svelte";
	import PropField from "./fields/PropField.svelte";
	import OriginalField from "./fields/OriginalField.svelte";
	import {
		fallbackFor,
		headroomFor,
		isOn,
		namedAttribute,
	} from "./inspector-values";

	type Props = {
		view: EditorView;
		version: number;
		target: ComponentAnchor;
		slug: string;
		props?: PropSpec[];
	};
	const { view, version, target, slug, props }: Props = $props();

	const specProps = $derived(target.spec.props);
	const shown = $derived(props ?? specProps);
	const attributes = $derived((void version, targetAttributes(view, target)));
	const element = $derived((void version, targetElement(view, target)));

	const commit = (changes: FieldChange[], host: HistoryHost = view) => {
		let next = targetAttributes(view, target);
		for (const change of [
			...changes,
			...changes.flatMap(fieldConsequences(specProps)),
		])
			next = withAttribute(next, ...change);
		commitAttributes(host as EditorView, target, next);
	};

	const source = $derived(namedAttribute(attributes, "src"));
	const video = (prop: PropSpec) =>
		prop.name === "poster" && source?.kind === "expression"
			? source.value
			: undefined;

	const headroom = (prop: PropSpec) =>
		headroomFor(attributes, specProps, prop, {
			stops: uploadedStops,
			rendered: () => renderedHeadroom(cellMedia(element) ?? element),
		});
</script>

{#each shown as prop (prop.name)}
	{#if prop.kind === "original"}
		<OriginalField
			id="postkit-field-{prop.name}"
			label={prop.label}
			{slug}
			source={namedAttribute(attributes, "src")}
			attribute={namedAttribute(attributes, prop.name)}
			onchange={commit}
		/>
	{:else}
		<PropField
			component={target.spec.name}
			{prop}
			{slug}
			history={() => view}
			attribute={namedAttribute(attributes, prop.name)}
			checked={isOn(attributes, specProps, prop.name)}
			fallback={fallbackFor(attributes, specProps, prop)}
			headroom={headroom(prop)}
			video={video(prop)}
			onchange={commit}
		/>
	{/if}
{/each}
