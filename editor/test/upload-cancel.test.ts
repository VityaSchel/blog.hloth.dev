import { describe, expect, test } from "bun:test";
import { transition } from "../src/media/machine";
import {
	aborted,
	canceled,
	canceling,
	converting,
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
	type Row,
} from "./upload-machine-fixture";

const ROWS: Row[] = [
	[
		"cancel while bytes upload aborts at once",
		sending,
		{ type: "cancel" },
		canceled,
	],
	[
		"cancel after the bytes went asks the server",
		sent,
		{ type: "cancel" },
		canceling(sent),
	],
	[
		"cancel while queued asks the server",
		queued,
		{ type: "cancel" },
		canceling(queued),
	],
	[
		"cancel while converting asks the server",
		still,
		{ type: "cancel" },
		canceling(still),
	],
	[
		"cancel while stalled asks the server",
		stalled(still),
		{ type: "cancel" },
		canceling(still),
	],
	[
		"cancel while a stalled upload sends aborts",
		stalled(sending),
		{ type: "cancel" },
		canceled,
	],
	[
		"canceling follows the stage",
		canceling(probing),
		converting("still", 0, 1),
		canceling(still),
	],
	[
		"canceling ends on a canceled job",
		canceling(still),
		job("canceled"),
		canceled,
	],
	["canceling ends on a finished job", canceling(still), job("done"), canceled],
	["canceling ends on a 499", canceling(still), aborted, canceled],
	[
		"canceling never inserts a late result",
		canceling(finishing),
		{ type: "response", response: ok },
		canceled,
	],
	[
		"canceling ends on a network error",
		canceling(still),
		{ type: "network" },
		canceled,
	],
	[
		"canceling ends on a dead server",
		canceling(still),
		{ type: "dead" },
		canceled,
	],
	[
		"canceling ignores a stall",
		canceling(still),
		{ type: "stall" },
		canceling(still),
	],
	[
		"canceling ignores a second cancel",
		canceling(still),
		{ type: "cancel" },
		canceling(still),
	],
	[
		"canceling ignores bytes",
		canceling(sent),
		{ type: "bytes", loaded: 10, total: 10 },
		canceling(sent),
	],
	["done ignores later events", done, converting("still", 1, 2), done],
	["failed ignores a cancel", failed("x"), { type: "cancel" }, failed("x")],
	[
		"canceled ignores a late ok",
		canceled,
		{ type: "response", response: ok },
		canceled,
	],
];

describe("upload machine: cancel, canceling and settled states", () => {
	for (const [name, from, event, to] of ROWS)
		test(name, () => expect(transition(from, event)).toEqual(to));
});
