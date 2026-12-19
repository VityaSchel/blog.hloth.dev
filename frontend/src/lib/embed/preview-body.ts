const readUpTo = async (response: Response, limit: number) => {
	const chunks: Uint8Array[] = [];
	let size = 0;
	const reader = response.body?.getReader();
	while (reader) {
		const { done, value } = await reader.read();
		if (done) break;
		chunks.push(value);
		size += value.length;
		if (size > limit) {
			await reader.cancel();
			break;
		}
	}
	return { bytes: Buffer.concat(chunks), over: size > limit };
};

export const readLimited = async (
	response: Response,
	url: string,
	limit: number,
): Promise<Uint8Array> => {
	const over = () => new Error(`${url} is over ${limit} bytes`);
	if (Number(response.headers.get("content-length") ?? 0) > limit) throw over();
	const read = await readUpTo(response, limit);
	if (read.over) throw over();
	return read.bytes;
};

export const readStart = async (
	response: Response,
	limit: number,
): Promise<Uint8Array> =>
	(await readUpTo(response, limit)).bytes.subarray(0, limit);
