import { describe, expect, test } from "bun:test";
import {
	DEAD_MESSAGE,
	NETWORK_MESSAGE,
	transition,
} from "../src/media/machine";
import {
	aborted,
	canceled,
	converting,
	denied,
	done,
	failed,
	finishing,
	job,
	ok,
	probing,
	queued,
	sending,
	sent,
	stalled,
	still,
	waiting,
	type Row,
} from "./upload-machine-fixture";

const ROWS: Row[] = [
	["any state starts a slot wait", done, { type: "wait", ahead: 0 }, waiting],
	[
		"a slot wait carries the files ahead of it",
		waiting,
		{ type: "wait", ahead: 3 },
		{ phase: "waiting", ahead: 3 },
	],
	[
		"any state starts uploading",
		canceled,
		{ type: "start", size: 10 },
		{ phase: "uploading", loaded: 0, total: 10 },
	],
	["waiting ignores a stall", waiting, { type: "stall" }, waiting],
	["waiting ignores a dead server", waiting, { type: "dead" }, waiting],
	["waiting cancels at once", waiting, { type: "cancel" }, canceled],
	[
		"uploading counts bytes",
		sending,
		{ type: "bytes", loaded: 6, total: 10 },
		{ phase: "uploading", loaded: 6, total: 10 },
	],
	[
		"uploading takes the queue position",
		sent,
		job("queued", { ahead: 2 }),
		queued,
	],
	["queued moves to probing", queued, job("probing"), probing],
	["probing moves to converting", probing, converting("still", 0, 1), still],
	[
		"converting counts steps",
		still,
		converting("hdr", 1, 3),
		{ phase: "converting", route: "hdr", done: 1, total: 3 },
	],
	["converting moves to finishing", still, job("finishing"), finishing],
	["a terminal job snapshot keeps the stage", sent, job("done"), sent],
	["a canceled job snapshot keeps the stage", still, job("canceled"), still],
	[
		"bytes after the transfer do not rewind",
		still,
		{ type: "bytes", loaded: 5, total: 10 },
		still,
	],
	[
		"an ok response settles done",
		finishing,
		{ type: "response", response: ok },
		done,
	],
	[
		"an error response settles failed",
		still,
		denied,
		{ phase: "failed", message: "Bad file.", detail: "x", retry: false },
	],
	["a 499 response settles canceled", still, aborted, canceled],
	[
		"a network error settles failed",
		sending,
		{ type: "network" },
		failed(NETWORK_MESSAGE),
	],
	["a stall keeps the stage", probing, { type: "stall" }, stalled(probing)],
	[
		"a stall during upload keeps the bytes",
		sending,
		{ type: "stall" },
		stalled(sending),
	],
	[
		"a second stall changes nothing",
		stalled(still),
		{ type: "stall" },
		stalled(still),
	],
	[
		"a poll answer clears a stall",
		stalled(still),
		converting("still", 0, 1),
		still,
	],
	[
		"a heartbeat clears a stall with the same stage",
		stalled(queued),
		job("queued", { ahead: 2 }),
		queued,
	],
	[
		"bytes clear an upload stall",
		stalled(sending),
		{ type: "bytes", loaded: 8, total: 10 },
		{ phase: "uploading", loaded: 8, total: 10 },
	],
	[
		"bytes leave a conversion stall",
		stalled(still),
		{ type: "bytes", loaded: 8, total: 10 },
		stalled(still),
	],
	[
		"a dead server fails a stall",
		stalled(still),
		{ type: "dead" },
		failed(DEAD_MESSAGE),
	],
	[
		"a dead server fails a working card",
		finishing,
		{ type: "dead" },
		failed(DEAD_MESSAGE),
	],
	[
		"a stalled card can still finish",
		stalled(finishing),
		{ type: "response", response: ok },
		done,
	],
];

describe("upload machine: stages, stalls and responses", () => {
	for (const [name, from, event, to] of ROWS)
		test(name, () => expect(transition(from, event)).toEqual(to));
});
