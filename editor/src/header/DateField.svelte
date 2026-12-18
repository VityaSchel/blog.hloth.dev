<script lang="ts">
	import {
		CalendarDate,
		getLocalTimeZone,
		today,
		type DateValue,
	} from "@internationalized/date";
	import {
		formatLongDateTime,
		formatShortDate,
	} from "blog.hloth.dev-shared/src/date-formatter";
	import * as Popover from "../lib/components/ui/popover/index.js";
	import * as Tooltip from "../lib/components/ui/tooltip/index.js";
	import { Calendar } from "../lib/components/ui/calendar/index.js";
	import { Button } from "../lib/components/ui/button/index.js";
	import { Input } from "../lib/components/ui/input/index.js";
	import { clockOf, combine } from "./dates";

	type Props = {
		label: string;
		value: string | undefined;
		optional?: boolean;
		onchange: (iso: string | undefined) => void;
	};
	const { label, value, optional = false, onchange }: Props = $props();

	let open = $state(false);
	let placeholder = $state<DateValue | undefined>();
	const now = today(getLocalTimeZone());
	const earliest = new CalendarDate(2000, 1, 1);
	const latest = new CalendarDate(now.year + 2, 12, 31);

	const date = $derived(value ? new Date(value) : null);
	const day = $derived(
		date
			? new CalendarDate(
					date.getFullYear(),
					date.getMonth() + 1,
					date.getDate(),
				)
			: undefined,
	);
	const clock = $derived(clockOf(date ?? new Date()));

	const commit = (next: Date | null) => {
		if (!next) return;
		const iso = next.toISOString();
		if (iso !== value) onchange(iso);
	};
	const pickDay = (picked: DateValue | undefined) => {
		if (picked) commit(combine(picked, clock));
	};
	const pickToday = () => {
		placeholder = now;
		pickDay(now);
	};
	const pickTime = (input: string) => {
		if (day && input) commit(combine(day, input));
	};
</script>

<div class="postkit-date">
	<span class="font-display font-semibold">{label}</span>
	<Popover.Root bind:open>
		<Tooltip.Root disabled={!date}>
			<Tooltip.Trigger>
				{#snippet child({ props })}
					<Popover.Trigger
						{...props}
						class="postkit-inline-button"
						aria-label={date ? `Edit ${label.toLowerCase()}` : undefined}
					>
						{#if date}
							<time datetime={date.toISOString()}>{formatShortDate(date)}</time>
						{:else}
							set a date
						{/if}
					</Popover.Trigger>
				{/snippet}
			</Tooltip.Trigger>
			{#if date}
				<Tooltip.Content side="bottom" sideOffset={6} class="px-2 py-1">
					{formatLongDateTime(date)}
				</Tooltip.Content>
			{/if}
		</Tooltip.Root>
		<Popover.Content
			align="start"
			sideOffset={8}
			collisionPadding={8}
			role="dialog"
			aria-label={label}
			class="w-auto"
			onOpenAutoFocus={(event) => event.preventDefault()}
		>
			<Calendar
				type="single"
				value={day}
				bind:placeholder
				onValueChange={pickDay}
				captionLayout="dropdown"
				minValue={earliest}
				maxValue={latest}
				initialFocus
			/>
			<div class="flex items-center gap-1.5">
				<Input
					type="time"
					aria-label="{label} time"
					value={clock}
					disabled={!day}
					class="flex-1"
					onchange={(event) => pickTime(event.currentTarget.value)}
				/>
				<Button variant="ghost" onclick={pickToday}>Today</Button>
				{#if optional && date}
					<Button
						variant="ghost"
						onclick={() => {
							onchange(undefined);
							open = false;
						}}
					>
						Clear
					</Button>
				{/if}
			</div>
		</Popover.Content>
	</Popover.Root>
</div>
