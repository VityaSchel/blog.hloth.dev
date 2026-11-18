const fieldUploads = new Map<string, string>();

export const fieldKey = (propName: string, identifier: string | undefined) =>
	`${propName}:${identifier ?? ""}`;

export const fieldUpload = (key: string) => fieldUploads.get(key);

export const trackFieldUpload = (key: string, upload: string) =>
	fieldUploads.set(key, upload);

export const propNameOf = (fieldId: string) =>
	fieldId.replace(/^postkit-field-/, "");
