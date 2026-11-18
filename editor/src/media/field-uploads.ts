const fieldUploads = new Map<string, string>();

export const fieldKey = (propName: string, identifier: string | undefined) =>
	`${propName}:${identifier ?? ""}`;

export const fieldUpload = (key: string) => fieldUploads.get(key);

export const trackFieldUpload = (key: string, upload: string) =>
	fieldUploads.set(key, upload);

export const propNameOf = (fieldId: string) =>
	fieldId.replace(/^postkit-field-/, "");

const revealers = new Map<string, () => void>();

export const onFieldReveal = (upload: string, reveal: () => void) => {
	revealers.set(upload, reveal);
	return () => void revealers.delete(upload);
};

export const fieldReveal = (upload: string) => {
	const registered = revealers.get(upload);
	if (registered) return registered;
	const field = document.querySelector<HTMLElement>(
		`[data-upload-field="${CSS.escape(upload)}"]`,
	);
	if (!field) return undefined;
	return () => {
		field.scrollIntoView({ block: "center", behavior: "instant" });
		field
			.querySelector<HTMLElement>("button:not(:disabled)")
			?.focus({ preventScroll: true });
	};
};
