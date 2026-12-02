import type { Node as PmNode } from "prosemirror-model";
import { Step, Transform } from "prosemirror-transform";
import { schema } from "../mdx-doc/schema";
import { createBaseline, serializeLineage } from "../mdx-doc/serialize";
import { remember } from "../mdx-doc/serialize/known";
import { docHash } from "../mdx-doc/hash";
import { documentDirectory, revisionOf, writeDocument } from "./documents";
import { reconcileAssets } from "./asset-trash";
import type { Session } from "./session";
import type { SaveRequest, SaveResult } from "../api";

const VERSION_WAIT_MS = 2000;

export const write = async (
	session: Session,
	doc: PmNode,
	client?: string,
	uploads: readonly string[] = [],
) => {
	const { source, lineage } = serializeLineage(
		{
			doc,
			frontmatter: session.frontmatter,
			declarations: session.declarations,
		},
		session.baseline,
	);
	const changed = source !== session.baseline.source;
	if (changed || uploads.length)
		await reconcileAssets(
			documentDirectory(session.slug),
			source,
			uploads,
			async () => {
				if (changed) await writeDocument(session.slug, source, client);
			},
		);
	if (changed) {
		session.baseline = remember(
			createBaseline(source, lineage),
			session.baseline,
			{ doc, frontmatter: session.frontmatter, source, lineage },
		);
		session.revision = revisionOf(source);
	}
};

const applySteps = (doc: PmNode, steps: unknown[]): PmNode => {
	const transform = new Transform(doc);
	for (const json of steps) transform.step(Step.fromJSON(schema, json));
	return transform.doc;
};

export const waitForVersion = async (session: Session, version: number) => {
	if (!session.lastSaveId) return;
	const deadline = Date.now() + VERSION_WAIT_MS;
	while (session.version < version && Date.now() < deadline)
		await new Promise((r) => setTimeout(r, 25));
};

const apply = (session: Session, request: SaveRequest): PmNode | SaveResult => {
	const current = request.version === session.version;
	const refused = {
		status: current ? "diverged" : "conflict",
		version: session.version,
	} as const;
	try {
		const next = applySteps(session.doc, request.steps);
		return docHash(next) === request.hash ? next : refused;
	} catch (error) {
		return current ? { status: "invalid", message: String(error) } : refused;
	}
};

export const commit = async (
	session: Session,
	request: SaveRequest,
): Promise<SaveResult> => {
	if (request.saveId === session.lastSaveId && session.lastResult)
		return session.lastResult;
	const next = apply(session, request);
	if ("status" in next) return next;
	await write(session, next, request.client, request.uploads);
	session.doc = next;
	session.version =
		Math.max(session.version, request.version) + request.steps.length;
	const result: SaveResult = {
		status: "saved",
		version: session.version,
	};
	session.lastSaveId = request.saveId;
	session.lastResult = result;
	return result;
};
