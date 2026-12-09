import type { Node as PmNode } from "prosemirror-model";
import {
	createBaseline,
	docFromBaseline,
	type Baseline,
} from "../mdx-doc/serialize";
import { importStatement, type Declarations } from "../mdx-doc/declarations";
import { stripSpans } from "../mdx-doc/spans";
import { withTrailingParagraph } from "../mdx-doc/normalize";
import { docHash } from "../mdx-doc/hash";
import { commit, waitForVersion, write } from "./commit";
import { remember } from "../mdx-doc/serialize/known";
import { assetDirectory, readDocument, revisionOf } from "./documents";
import { rememberedImports } from "./asset-trash";
import type { DocumentResult, SaveRequest, SaveResult } from "../api";

export type Session = {
	slug: string;
	doc: PmNode;
	frontmatter: string | null;
	declarations: Declarations;
	version: number;
	revision: string;
	baseline: Baseline;
	queue: Promise<unknown>;
	lastSaveId?: string;
	lastResult?: SaveResult;
};

const sessions = new Map<string, Session>();

const mergeDeclarations = (
	base: Declarations,
	extra?: Declarations,
): Declarations => ({
	imports: new Map([...(extra?.imports ?? []), ...base.imports]),
	definitions: new Map([...(extra?.definitions ?? []), ...base.definitions]),
});

export const sessionDoc = (baseline: Baseline) =>
	withTrailingParagraph(stripSpans(docFromBaseline(baseline)));

const buildSession = async (
	slug: string,
	previous?: Session,
): Promise<Session> => {
	const source = await readDocument(slug);
	const baseline = createBaseline(source);
	const doc = sessionDoc(baseline);
	const frontmatter = baseline.frontmatter?.raw ?? null;
	remember(baseline, null, { doc, frontmatter, source });
	return {
		slug,
		doc,
		frontmatter,
		declarations: mergeDeclarations(
			mergeDeclarations(baseline.declarations, previous?.declarations),
			{
				imports: rememberedImports(assetDirectory(slug)),
				definitions: new Map(),
			},
		),
		version: 0,
		revision: revisionOf(source),
		baseline,
		queue: Promise.resolve(),
	};
};

const isCurrent = async (session: Session) => {
	const revision = revisionOf(await readDocument(session.slug));
	return revision === session.revision;
};

const enqueue = <T>(session: Session, work: () => Promise<T>): Promise<T> => {
	const run = session.queue.then(work);
	session.queue = run.catch(() => undefined);
	return run;
};

export const getSession = async (slug: string): Promise<Session> => {
	const existing = sessions.get(slug);
	if (existing && (await enqueue(existing, () => isCurrent(existing))))
		return existing;
	const session = await buildSession(slug, existing);
	sessions.set(slug, session);
	return session;
};

export const invalidateSession = (slug: string) => sessions.delete(slug);

export const sessionState = (session: Session): DocumentResult => ({
	doc: session.doc.toJSON(),
	frontmatter: session.frontmatter,
	version: session.version,
	hash: docHash(session.doc),
});

export const saveSteps = async (
	slug: string,
	request: SaveRequest,
): Promise<SaveResult> => {
	const session = await getSession(slug);
	await waitForVersion(session, request.version);
	return enqueue(session, () => commit(session, request));
};

export const setFrontmatter = async (
	slug: string,
	raw: string,
	client?: string,
) => {
	const session = await getSession(slug);
	return enqueue(session, async () => {
		session.frontmatter = raw;
		await write(session, session.doc, client);
	});
};

export const registerImport = (slug: string, stem: string, file: string) =>
	registerNamedImport(slug, stem.replace(/\W/g, "").slice(0, 12), file);

export const registerNamedImport = async (
	slug: string,
	name: string,
	file: string,
): Promise<string> => {
	const session = await getSession(slug);
	const base = name.replace(/\W/g, "") || "asset";
	let identifier = base;
	let counter = 2;
	while (session.declarations.imports.has(identifier))
		identifier = `${base}${counter++}`;
	session.declarations.imports.set(
		identifier,
		importStatement(identifier, `./${file}`),
	);
	return identifier;
};

export const registerSharedImport = async (
	slug: string,
	name: string,
	file: string,
): Promise<string> => {
	const session = await getSession(slug);
	for (const [identifier, line] of session.declarations.imports)
		if (line === importStatement(identifier, `./${file}`)) return identifier;
	return registerNamedImport(slug, name, file);
};
