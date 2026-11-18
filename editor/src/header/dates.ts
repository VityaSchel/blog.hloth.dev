import type { DateValue } from "@internationalized/date";

const pad = (value: number) => String(value).padStart(2, "0");

export const clockOf = (date: Date) =>
	`${pad(date.getHours())}:${pad(date.getMinutes())}`;

export const combine = (day: DateValue, clock: string) => {
	const [hours, minutes] = clock.split(":").map(Number);
	const next = new Date(day.year, day.month - 1, day.day, hours, minutes);
	return Number.isNaN(next.valueOf()) ? null : next;
};
