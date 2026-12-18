export const bufferPage = async (
	response: Response,
	rewrite?: (html: string) => string,
) => {
	const body = await response.arrayBuffer();
	return new Response(
		rewrite ? rewrite(new TextDecoder().decode(body)) : body,
		{
			status: response.status,
			statusText: response.statusText,
			headers: response.headers,
		},
	);
};
