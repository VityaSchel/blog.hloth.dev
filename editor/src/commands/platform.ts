import { platformOf } from "blog.hloth.dev-shared/src/shortcut-format";

export const platform = platformOf(
	typeof navigator === "undefined" ? "" : navigator.platform,
);
