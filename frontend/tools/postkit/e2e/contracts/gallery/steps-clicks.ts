import { fastClicksChangeNothing } from "../../helpers/fast-clicks";
import { BEFORE, items } from "./page";

export const fastClicksOnItem = fastClicksChangeNothing({
	item: (page) => items(page).first(),
	before: BEFORE,
	source: "galleryOne",
});
