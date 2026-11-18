import type { Story, StoryState } from "../registry";
import type { UploadState } from "../../media/machine";
import { percentOf, statusText } from "../../media/card";
import { errorCause } from "../../media/error-causes";
import { DEAD_MESSAGE } from "../../media/protocol";

const THUMB =
	"data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAoHBwgHBgoICAgLCgoLDhgQDg0NDh0VFhEYIx8lJCIfIiEmKzcvJik0KSEiMEExNDk7Pj4+JS5ESUM8SDc9Pjv/2wBDAQoLCw4NDhwQEBw7KCIoOzs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozv/wAARCABAAEADASIAAhEBAxEB/8QAHAAAAgMAAwEAAAAAAAAAAAAABQYCBAcAAQMI/8QAMhAAAgEDAQYEBAYDAQAAAAAAAQIDAAQRBQYSITFBUSIyYXETFBWRB0KBobHRUmLB8f/EABkBAAIDAQAAAAAAAAAAAAAAAAIDAQQFAP/EAB0RAQADAAMBAQEAAAAAAAAAAAEAAhEDEiEEMVH/2gAMAwEAAhEDEQA/ANO1TaHTNGsTd3k4RD5UHmc/6jrSfL+JEt0WOnaekQPN5mLfrgcKzi5e91q7jiTJZ2zujyovYelGLrZ+aBFSKcSuoxukHGevAfzQaf2NKRot9otVvG8F+Q3URBR/Ar2F/qIkAa+nJHEEvSfYaddw3aM7pAeoXP3xTUlzAJgS7Mox0596XbR8Y+oJ6Qi+0VzYhBPdFmblvAE/3VwbXR28JkubVmXGGMJ6d8GlDaDT5L6YSWcwwR4VJwR6VHStKvd/4dzKIFIwUyWDDvx/5UDhuyLUFzJp+l6ha6pZLcWUqyxd88Qex9auHiME4x26VnOyNlqGzu0ws5MyWV7kLIPKSASp9DWimL4m6c+/vThH8la1WrjMa2RgyZ7hgAi4KnHOiepajNAm5EgUScN4DifTNZ/petT2EbxhmMT43hzwRyIoxDqqT2rRNO10hJZHbzoe2OtT1BjS7L0t78uOLLyyccT7VUkvpXk3lIGO71TuZo7oFCWRsYzyoZ9Pn38KpIJ555/vRHUILazHe2vmlCKFGeec5/ejdnqUm6YGCyIOhAyKUNCa00xJPiEtLIMELxA/fnRdL0soWAm2UnixAZm9h0qrYO0fSz1joly62qzwxF3iw6IgyWx0xTJp97DqFol1bkNG44d1PUH1pE2d2gtbK8K3SSfDPBZMcj1OKe4be3M73UKKHkA8SnAcY5kcj70fF4RfMqmk+aoLN3uGAVjGnMrxoh9M3sMmCO/lNd2dy9vPIgQHLfar5lkTxmIEdSvSrHPpdg8QdYPOlTA+CZx7VA6bcDxfHP6rReO9G6SUDDupzXPnI5DjBHuKrbHlSULawuHYb9ww9jiitjasknhJJB5njU7VWnlEVvGru3LeYKKLXFlqWl2onnsg0ZOC8LBgvv2oWxDrXJ620EjABhvelNmi6hJZSQ2zyb0chC7hOd3Pak6DUmtYZJ2TcVVyeHP29auaHNdXF9BcNKWO8GUcMDFAKOwrgmTPHVku1kAJB54pt0+e3uIhHOHCMPyKB9xSe00jWETboMrDxZ6euKnZy3kY3Vmcj/EnP/lan10LW0md890rkb22dsJ2Js5mjA/KRw/uuoNkPmiY7e9WOYDO5MMA+xFUdMlulCsMsMd6NywtcRLdmb5eSAeZD09R1rMVq+zQr6QbcbNatp5xc27RqDlZUOV9wwph2a1qURta3W65HhJJ4MKsWGq6lCgXfjvEA/I2D9jRG2+maksivZ/Am5sFjIJPfhQPs7cPYsbT6SLXduYo3ezkGFVCSEc9/TtVbRXljxJG6MRjj1FPlpo0s9jPbXpdbWVCojBw59c9KDN+H95aSsbG8SSHOFWTg+DzyeXCnVotYl5QtP/Z";
const SHEET = "w-[592px]";
const FILE = "f0a77f269fae089b.avif";
const HEIC = "IMG_4512.heic";
const LONG =
	"IMG_4512 from the long weekend at the lake house, edited again.heic";

const filled = {
	label: "Image file",
	class: SHEET,
	name: FILE,
	meta: "1600 × 1000 · 412 KB · AVIF",
	thumbnail: THUMB,
};
const empty = { label: "Image file", class: SHEET };

const busy = (state: UploadState, elapsedMs = 1000) => ({
	...filled,
	name: HEIC,
	thumbnail: null,
	stage: { label: statusText(state), percent: percentOf(state), elapsedMs },
});
const converting = (route: "still" | "hdr", done: number, total: number) =>
	({ phase: "converting", route, done, total }) as const;

const failed = (message: string, detail: string) => ({
	...filled,
	failure: {
		...errorCause({ message, detail }, HEIC),
		log: `${message}\n\n${detail}`,
	},
});
const TRANSIENT = failed(
	DEAD_MESSAGE,
	"GET /_editor/media?job=upload-1-1&after=4 · no answer for 60 s",
);
const DETERMINISTIC = failed(
	"Conversion failed: hdr-pair probe exited 1",
	"hdr-pair probe exited 1: cannot decode: IMG_4512.heic",
);
const GAIN_MAP = failed(
	"Conversion failed: postkit: gain map lost",
	"postkit: gain map lost (avifgainmaputil printmetadata found no gain map)",
);
const VIDEO = {
	...filled,
	label: "Video file",
	accept: "video",
	name: "clip.webm",
	thumbnail: null,
};

const states: Record<string, StoryState> = {
	empty: { props: empty },
	"dragover-empty": { props: { ...empty, dragover: "valid" } },
	filled: { props: filled },
	"filled-hdr": { props: { ...filled, hdr: "HDR · 2.3 stops" } },
	"filled-reencoded": {
		props: {
			...filled,
			name: HEIC,
			note: "Re-encoded · 18.2 MB → 1.1 MB",
			meta: "4032 × 3024",
		},
	},
	"filled-reencoded-narrow": {
		props: {
			...filled,
			class: "w-[288px]",
			name: HEIC,
			note: "Re-encoded · 18.2 MB → 1.1 MB",
			meta: "4032 × 3024",
		},
	},
	"filled-reencoded-hdr-narrow": {
		props: {
			...filled,
			class: "w-[288px]",
			name: HEIC,
			note: "Re-encoded · 18.2 MB → 1.1 MB",
			meta: "4032 × 3024",
			hdr: "HDR · 2.3 stops",
		},
	},
	hover: {
		props: filled,
		actions: [{ hover: "[data-slot=item] [data-slot=button]" }],
	},
	"dragover-replace": { props: { ...filled, dragover: "valid" } },
	"dragover-invalid": { props: { ...filled, dragover: "invalid" } },
	"uploading-bytes": {
		props: busy({ phase: "uploading", loaded: 3_355_443, total: 8_493_465 }),
	},
	"queued-1-ahead": { props: busy({ phase: "queued", ahead: 1 }) },
	"converting-still": { props: busy(converting("still", 0, 1)) },
	"converting-hdr-2-of-3": { props: busy(converting("hdr", 2, 3)) },
	"elapsed-6s": { props: busy(converting("still", 0, 1), 6000) },
	stalled: {
		props: busy({ phase: "stalled", from: converting("hdr", 1, 3) }, 24_000),
	},
	canceling: {
		props: busy({ phase: "canceling", from: converting("still", 0, 1) }),
	},
	"failed-transient": { props: TRANSIENT },
	"failed-deterministic": { props: DETERMINISTIC },
	"failed-gain-map": { props: GAIN_MAP },
	"failed-details-open": { props: { ...TRANSIENT, detailsOpen: true } },
	canceled: { props: filled, ariaOnly: true },
	"long-name": {
		props: { ...filled, name: LONG, class: "w-[592px] min-[1000px]:w-[248px]" },
		widths: [720, 1280],
	},
	"video-variant": {
		props: { ...VIDEO, meta: "1920 × 1080 · 0:14 · WebM + HEVC for Safari" },
	},
	"video-advanced-open": {
		props: {
			...VIDEO,
			meta: "1920 × 1080 · 0:14 · WebM",
			advancedOpen: true,
			companion: {
				label: "Safari version",
				name: "clip-hvc1.mp4",
				meta: "1920 × 1080 · 0:14 · HEVC",
				note: "Generated with the WebM.",
			},
		},
	},
};

export default {
	id: "asset-field",
	kind: "view",
	group: "content",
	view: () => import("../../ui/inspector/fields/AssetItem.svelte"),
	states,
} satisfies Story;
