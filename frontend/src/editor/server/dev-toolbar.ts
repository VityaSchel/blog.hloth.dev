const DEV_TOOLBAR_SCRIPT =
	/<script[^>]*dev-toolbar\/entrypoint\.js[^>]*><\/script>/;

export const stripDevToolbar = (html: string) =>
	html.replace(DEV_TOOLBAR_SCRIPT, "");
