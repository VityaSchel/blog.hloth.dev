export const readLimited = async (
	response: Response,
	url: string,
	limit: number,
): Promise<Uint8Array> => {
	const over = () => new Error(`${url} is over ${limit} bytes`);
	if (Number(response.headers.get("content-length") ?? 0) > limit) throw over();
	const reader = response.body?.getReader();
	if (!reader) return new Uint8Array();
	const chunks: Uint8Array[] = [];
	let size = 0;
	for (;;) {
		const { done, value } = await reader.read();
		if (done) return Buffer.concat(chunks);
		size += value.length;
		if (size > limit) {
			await reader.cancel();
			throw over();
		}
		chunks.push(value);
	}
};
