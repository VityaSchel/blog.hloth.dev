export const figcaptionAttributes = (aspectRatio: number, fill?: boolean) => ({
	style: `--max-width-px: ${Math.min(500 * aspectRatio, 680) + "px"}; --max-width: ${fill || aspectRatio < 1 ? "100%" : "var(--max-width-px)"};`,
	class: "in-[.panorama]:px-[max(var(--m),calc(50cqw-var(--w)/2))]",
});
