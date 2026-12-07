export const GALLERY_LAYOUTS = ["rows", "featured", "columns"] as const;

export type GalleryLayoutName = (typeof GALLERY_LAYOUTS)[number];

export const galleryLayouts = (count: number): GalleryLayoutName[] =>
	count < 2 ? [] : count < 3 ? ["featured"] : ["featured", "columns"];
