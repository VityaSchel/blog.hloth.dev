import { describe, expect, test } from "bun:test";
import { cn } from "../src/lib/utils";
import { tv } from "../src/lib/tv";

describe("chrome type scale survives class merging", () => {
	test.each([
		[
			["text-sm text-muted-foreground", "text-chrome-xs text-muted-foreground"],
			"text-chrome-xs text-muted-foreground",
		],
		[
			["text-sm font-normal text-destructive", "text-chrome-xs"],
			"font-normal text-destructive text-chrome-xs",
		],
		[
			["text-chrome-sm text-foreground", "text-chrome-xs"],
			"text-foreground text-chrome-xs",
		],
		[["text-muted-foreground", "text-postkit-warning"], "text-postkit-warning"],
	])("cn(%p) keeps the size and the color", (inputs, expected) => {
		expect(cn(...inputs)).toBe(expected);
	});

	test("tv keeps both a chrome size and a color in base and variants", () => {
		const variants = tv({
			base: "flex text-chrome-sm text-postkit-ink",
			variants: { size: { xs: "text-chrome-xs" } },
		});
		expect(variants({})).toBe("flex text-chrome-sm text-postkit-ink");
		expect(variants({ size: "xs" })).toBe(
			"flex text-postkit-ink text-chrome-xs",
		);
	});
});
