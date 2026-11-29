import { expect, test, type Page } from "@playwright/test";
import {
	openRealPost,
	realSource,
	resetRealPost,
	writeRealPost,
} from "../helpers/real-post";
import { expectFormParity } from "../helpers/image-chain";
import { waitForRenders } from "../helpers/editor";
import { items, placed, selectItem } from "../contracts/gallery/page";

const BLANK = '<Carousel>\n\t<Image alt="" />\n</Carousel>';
const EMBED = '<Embed url="">\n</Embed>\n\n';
const GALLERY = [
	'<Gallery caption="Three pictures, one [link](https://example.org)">',
	'\t<Image alt="banner" src={placeholder1} />',
	'\t<Image alt="wide" src={imgf0a77f269} />',
	'\t<Image alt="tall" src={imga47d9fb73}>',
	"\t\tA caption on one picture",
	"\t</Image>",
	"</Gallery>",
].join("\n");

test.use({ viewport: { width: 720, height: 900 }, deviceScaleFactor: 2 });
test.describe.configure({ timeout: 300_000 });

const open = async (page: Page) => {
	await writeRealPost(
		(await realSource()).replace(BLANK, GALLERY).replace(EMBED, ""),
	);
	await openRealPost(page);
	await placed(page);
	await waitForRenders(page);
};

test.describe("a gallery at rest is the site's grid", () => {
	test.afterEach(({ page }) => resetRealPost(page));

	test("it matches the page pixel for pixel at 720 and 1280", async ({
		page,
	}) => {
		await open(page);
		await expectFormParity(page, "Gallery", 0, "gallery-rest", [720, 1280]);
	});

	test("it matches the page again after an item was selected and left", async ({
		page,
	}) => {
		await open(page);
		await selectItem(page, 1);
		await page.keyboard.press("Escape");
		await page.keyboard.press("Escape");
		await expect(items(page).nth(1)).not.toHaveClass(/is-selected/);
		await expectFormParity(page, "Gallery", 0, "gallery-left", [720]);
	});
});
