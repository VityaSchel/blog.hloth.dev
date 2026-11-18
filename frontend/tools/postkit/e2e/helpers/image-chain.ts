import { expect, type Page } from "@playwright/test";
import { realSource, writeRealPost, openRealPost } from "./real-post";
import {
	editorBlock,
	editorBlocks,
	expectFile,
	pickForm,
	type FormName,
} from "./image-forms";
import { failing, formParity, type FormVerdict } from "./form-parity";

export const PLAIN = '<Image src={imga47d9fb73} alt="" />';
export const CAPTIONED =
	'<Image src={placeholder1} alt="123" background>\n\t1\n</Image>';
export const PANORAMA =
	'<Panorama>\n\t<Image alt="" src={imgf0a77f269} />\n</Panorama>';
export const CAROUSEL = '<Carousel>\n\t<Image alt="" />\n</Carousel>';
const EMBED = '<Embed url="">\n</Embed>';
export const PAIR =
	'<Carousel>\n\t<Image alt="" />\n\t<Image alt="" src={imgf0a77f269} />\n</Carousel>';

export const wrap = (form: FormName, inner: string) =>
	form === "Image"
		? inner
		: `<${form}>\n${inner.replace(/^/gm, "\t")}\n</${form}>`;

const report = (label: string, verdicts: FormVerdict[]) =>
	console.log(
		`[convert-parity] ${label}\n${verdicts
			.map((verdict) => `  ${verdict.set} ${verdict.ratio}% (${verdict.size})`)
			.join("\n")}`,
	);

export const expectFormParity = async (
	page: Page,
	form: FormName,
	index: number,
	name: string,
	widths?: number[],
) => {
	const verdicts = await formParity(page, form, index, name, widths);
	report(name, verdicts);
	expect(failing(verdicts), `${name}: editor and page pixels`).toEqual([]);
};

const renderable = async () =>
	(await realSource())
		.replace(`${CAROUSEL}\n\n`, "")
		.replace(`${EMBED}\n\n`, "");

export const openRenderable = async (page: Page) => {
	const source = await renderable();
	await writeRealPost(source);
	await openRealPost(page);
	return source;
};

export const chain = async (
	page: Page,
	inner: string,
	imageIndex: number,
	forms: FormName[],
	shoot: string | null,
) => {
	const original = await openRenderable(page);
	let block = editorBlock(page, "Image", imageIndex);
	for (const form of forms) {
		await pickForm(page, block, form);
		await expectFile(page, original.replace(inner, wrap(form, inner)));
		const index = form === "Image" ? imageIndex : 0;
		block = editorBlock(page, form, index);
		if (shoot) await expectFormParity(page, form, index, `${shoot}-${form}`);
	}
	await expect(editorBlocks(page, "Panorama")).toHaveCount(1);
};
