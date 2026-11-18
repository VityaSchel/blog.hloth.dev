import { describe, expect, test } from "bun:test";
import { errorCause } from "../src/media/error-causes";
import {
	ACTION_MS,
	SHORT_MS,
	UNTIL_RESOLVED,
} from "../src/feedback/toast-catalog";
import { IMAGEIO, LOG, SERVER, labels, run, setup } from "./toast-fixture";

describe("toast catalog rows", () => {
	test("Image added: success, Show, 8 s with an action and 4 s without", () => {
		const { fake, toasts } = setup();
		let shown = 0;
		toasts.uploadAdded({
			batch: "b1",
			name: "IMG_4512.heic",
			show: () => shown++,
		});
		const row = fake.shown.get("upload:b1");
		expect(row).toMatchObject({
			kind: "success",
			title: "Image added",
			description: "IMG_4512.heic",
			duration: ACTION_MS,
		});
		expect(labels(row)).toEqual(["Show"]);
		run(row, "Show");
		expect(shown).toBe(1);
		toasts.uploadAdded({ batch: "b2", name: "clip.mov", noun: "video" });
		expect(fake.shown.get("upload:b2")).toMatchObject({
			title: "Video added",
			duration: SHORT_MS,
			actions: [],
		});
	});

	test("Added 3 images for an off-screen batch", () => {
		const { fake, toasts } = setup();
		toasts.uploadsAdded({ batch: "b", count: 3, show: () => undefined });
		expect(fake.shown.get("upload:b")).toMatchObject({
			kind: "success",
			title: "Added 3 images",
		});
		toasts.uploadsAdded({ batch: "c", count: 1 });
		expect(fake.shown.get("upload:c")?.title).toBe("Added 1 image");
	});

	test("a deterministic failure offers Show and Details, never Retry", () => {
		const { fake, opened, toasts } = setup();
		const cause = errorCause(IMAGEIO, "IMG_4512.heic");
		toasts.uploadFailed({
			batch: "f",
			cause,
			retry: () => undefined,
			show: () => undefined,
			log: LOG,
		});
		const row = fake.shown.get("upload:f");
		expect(row).toMatchObject({
			kind: "error",
			title: "Couldn't read IMG_4512.heic",
			description:
				"macOS couldn't read this file. Export it as JPEG and try again.",
			duration: UNTIL_RESOLVED,
		});
		expect(labels(row)).toEqual(["Show", "Details"]);
		run(row, "Details");
		expect(opened).toEqual([
			{ title: "Couldn't read IMG_4512.heic", log: LOG },
		]);
		expect(row?.actions.find(({ label }) => label === "Details")?.keep).toBe(
			true,
		);
	});

	test("a transient failure offers Retry, Show and Details", () => {
		const { fake, toasts } = setup();
		let retried = 0;
		const cause = errorCause(SERVER, "IMG_4512.heic");
		toasts.uploadFailed({
			batch: "t",
			cause,
			retry: () => retried++,
			show: () => undefined,
			log: "500",
		});
		const row = fake.shown.get("upload:t");
		expect(row?.title).toBe("Couldn't upload IMG_4512.heic");
		expect(labels(row)).toEqual(["Retry", "Show", "Details"]);
		run(row, "Retry");
		expect(retried).toBe(1);
	});

	test("progress updates one toast in place and settles by dismissing it", () => {
		const { fake, toasts } = setup();
		const step = (current: number, fraction: number) =>
			toasts.uploadsProgress({
				batch: "p",
				current,
				total: 3,
				stage: "Converting to AVIF",
				fraction,
				show: () => undefined,
				cancelAll: () => undefined,
			});
		step(1, 0.2);
		step(2, 1.4);
		expect(fake.shown.size).toBe(1);
		expect(fake.shown.get("upload:p")).toMatchObject({
			kind: "loading",
			title: "Uploading 3 images",
			description: "2 of 3 · Converting to AVIF",
			progress: 1,
		});
		expect(labels(fake.shown.get("upload:p"))).toEqual(["Show", "Cancel all"]);
		toasts.uploadSettled("p");
		expect(fake.shown.size).toBe(0);
	});

	test("save retrying and offline are distinct rows on one id", () => {
		const { fake, toasts } = setup();
		toasts.saveRetrying();
		const retrying = fake.shown.get("save");
		toasts.saveOffline();
		const offline = fake.shown.get("save");
		expect(fake.shown.size).toBe(1);
		expect(retrying).toMatchObject({
			kind: "error",
			title: "Couldn't save, retrying",
		});
		expect(offline).toMatchObject({
			kind: "warning",
			title: "Server offline, retrying",
		});
		expect(offline?.description).not.toBe(retrying?.description);
		toasts.saveRecovered();
		expect(fake.shown.size).toBe(0);
		expect(fake.history).toEqual(["show save", "show save", "dismiss save"]);
	});

	test("the header row has its own id and dismisses on its own", () => {
		const { fake, toasts } = setup();
		toasts.saveRetrying();
		toasts.headerSaveFailed();
		toasts.headerSaved();
		expect([...fake.shown.keys()]).toEqual(["save"]);
	});
});
