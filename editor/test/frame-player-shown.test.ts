import { describe, expect, test } from "bun:test";
import "./svelte-runes";
import { flush, mountFixture, useMount } from "./primitives-mount";
import { REPAIR_MS } from "../src/media/frame-presented";
import type { framePlayer } from "../src/ui/inspector/fields/frame-player.svelte";

type Player = ReturnType<typeof framePlayer>;

useMount();

const TIMES = Array.from({ length: 30 }, (_, index) => index / 10);

const fakeVideo = () => {
	const waiting = new Map<number, VideoFrameRequestCallback>();
	const seeks: number[] = [];
	let handle = 0;
	let time = 0;
	const video = {
		seeking: false,
		duration: 3,
		videoWidth: 0,
		videoHeight: 0,
		get currentTime() {
			return time;
		},
		set currentTime(value: number) {
			time = value;
			seeks.push(value);
		},
		pause: () => undefined,
		requestVideoFrameCallback(callback: VideoFrameRequestCallback) {
			handle += 1;
			waiting.set(handle, callback);
			return handle;
		},
		cancelVideoFrameCallback(id: number) {
			waiting.delete(id);
		},
	};
	const present = async (mediaTime: number) => {
		const callbacks = [...waiting.values()];
		waiting.clear();
		for (const callback of callbacks)
			callback(0, { mediaTime } as VideoFrameCallbackMetadata);
		await flush();
	};
	return { video: video as unknown as HTMLVideoElement, seeks, present };
};

const loadedPlayer = async () => {
	let player: Player | undefined;
	await mountFixture("frame-player", {
		onplayer: (made: Player) => (player = made),
	});
	const fake = fakeVideo();
	player!.video = fake.video;
	player!.load(TIMES, 0);
	player!.loaded();
	await flush();
	await fake.present(0);
	return { player: player!, ...fake };
};

const frameOfTime = (seconds: number) => Math.floor(seconds * 10 + 1e-9);

describe("the poster frame picker and the frame on screen", () => {
	test("is settled only once the video presents the readout's frame", async () => {
		const { player, present } = await loadedPlayer();
		expect(player.settled).toBe(true);
		for (let press = 0; press < 6; press += 1)
			player.move({ kind: "frame", delta: 1 });
		await flush();
		expect(player.index).toBe(6);
		expect(player.settled).toBe(false);
		await present(0.6);
		expect(player.settled).toBe(true);
	});

	test("a stale frame is sought again and ⌘↵ waits for the frame it shows", async () => {
		const { player, seeks, present } = await loadedPlayer();
		for (let press = 0; press < 6; press += 1)
			player.move({ kind: "frame", delta: 1 });
		await flush();
		await present(0.5);
		let picked: ReturnType<Player["pick"]> | undefined;
		void player.pickShown().then((pick) => (picked = pick));
		const sought = seeks.length;
		await Bun.sleep(REPAIR_MS + 60);
		await flush();
		expect(picked, "nothing is applied while frame 5 shows").toBeUndefined();
		const again = seeks.slice(sought);
		expect(again.length).toBeGreaterThan(0);
		expect(again.map(frameOfTime)).toEqual(again.map(() => 6));
		await present(0.6);
		await Bun.sleep(40);
		expect(picked?.index).toBe(6);
		expect(picked?.time).toBe(0.6);
	});
});
