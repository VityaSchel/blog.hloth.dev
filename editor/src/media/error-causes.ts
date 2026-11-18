import { middleTruncate } from "blog.hloth.dev-shared/src/truncate";
import { DEAD_MESSAGE, NETWORK_MESSAGE } from "./protocol";

export type CauseAction = "retry" | "choose" | "remove" | "details";

export type Failure = {
	message: string;
	detail?: string;
	retry?: boolean;
	http?: number;
};

export type ErrorCause = {
	title: string;
	cause: string;
	retryable: boolean;
	actions: CauseAction[];
};

export const FILE_NAME_LIMIT = 24;

const TRANSIENT: CauseAction[] = ["retry", "choose", "remove", "details"];
const DETERMINISTIC: CauseAction[] = ["choose", "remove", "details"];

type Row = {
	matches: (failure: Failure, text: string) => boolean;
	title: (file: string, failure: Failure) => string;
	cause: (failure: Failure) => string;
	retryable: boolean;
};

const said = (pattern: RegExp) => (_: Failure, text: string) =>
	pattern.test(text);

const fixed = (cause: string) => () => cause;

const GENERIC = /^Conversion failed:/;
const UNREADABLE = /couldn't be read/;

const ROWS: Row[] = [
	{
		matches: (failure) =>
			(failure.http ?? 0) >= 500 ||
			failure.message === NETWORK_MESSAGE ||
			failure.message === DEAD_MESSAGE,
		title: (file) => `Couldn't upload ${file}`,
		cause: fixed("The dev server stopped responding."),
		retryable: true,
	},
	{
		matches: said(
			/postkit: step ceiling:|^The converter stopped responding \(/m,
		),
		title: (file) => `Couldn't convert ${file}`,
		cause: fixed("The converter stopped responding."),
		retryable: true,
	},
	{
		matches: said(/no decode delegate|heic\.la/),
		title: (file) => `Couldn't read ${file}`,
		cause: fixed("The converter couldn't read this file type."),
		retryable: false,
	},
	{
		matches: said(
			/hdr-pair(?: probe| sdr)? exited|cannot decode:|^unsupported: |^macOS couldn't decode/m,
		),
		title: (file) => `Couldn't read ${file}`,
		cause: fixed(
			"macOS couldn't read this file. Export it as JPEG and try again.",
		),
		retryable: false,
	},
	{
		matches: said(/postkit: gain map lost|^Couldn't keep the HDR gain map/m),
		title: () => "Couldn't keep the HDR gain map",
		cause: fixed("The re-encoded file lost its HDR data."),
		retryable: false,
	},
	{
		matches: (failure) => failure.retry === false,
		title: (file, failure) =>
			`${UNREADABLE.test(failure.message) ? "Couldn't read" : "Couldn't add"} ${file}`,
		cause: (failure) => failure.message,
		retryable: false,
	},
	{
		matches: said(/postkit: avifenc exited (?!127\b)\d+/),
		title: (file) => `Couldn't encode ${file}`,
		cause: fixed("The AVIF encoder stopped with an error."),
		retryable: true,
	},
	{
		matches: () => true,
		title: (file) => `Couldn't convert ${file}`,
		cause: ({ message }) =>
			!message || GENERIC.test(message)
				? "The converter stopped with an error."
				: message,
		retryable: true,
	},
];

const rowOf = (failure: Failure) => {
	const text = `${failure.message}\n${failure.detail ?? ""}`;
	return ROWS.find((row) => row.matches(failure, text))!;
};

export const isRetryable = (failure: Failure) => rowOf(failure).retryable;

export const errorCause = (failure: Failure, name: string): ErrorCause => {
	const row = rowOf(failure);
	const file = middleTruncate(name, FILE_NAME_LIMIT);
	return {
		title: row.title(file, failure),
		cause: row.cause(failure),
		retryable: row.retryable,
		actions: row.retryable ? TRANSIENT : DETERMINISTIC,
	};
};
