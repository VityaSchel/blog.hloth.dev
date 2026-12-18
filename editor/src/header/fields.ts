import {
	CATEGORIES_IDS,
	type CategoryId,
} from "blog.hloth.dev-shared/src/categories";
import { readFrontmatter } from "../mdx-doc/frontmatter";

type HeaderFields = {
	title?: string;
	excerpt?: string;
	category?: CategoryId;
	readTime?: number;
	banner?: string;
	bannerAlt?: string;
	createdAt?: string;
	updatedAt?: string;
};

export type HeaderKey = keyof HeaderFields;

const text = (value: unknown) =>
	typeof value === "string" ? value : undefined;

const isoDate = (value: unknown) => {
	if (value === undefined || value === null) return undefined;
	const parsed = value instanceof Date ? value : new Date(String(value));
	return Number.isNaN(parsed.valueOf()) ? undefined : parsed.toISOString();
};

export const headerFields = (raw: string): HeaderFields => {
	const fields = readFrontmatter(raw);
	return {
		title: text(fields.title),
		excerpt: text(fields.excerpt),
		category: CATEGORIES_IDS.find((id) => id === fields.category),
		readTime: typeof fields.readTime === "number" ? fields.readTime : undefined,
		banner: text(fields.banner),
		bannerAlt: text(fields.bannerAlt),
		createdAt: isoDate(fields.createdAt),
		updatedAt: isoDate(fields.updatedAt),
	};
};

export const frontmatterDate = (iso: string | undefined) =>
	iso?.replace(/\.\d{3}Z$/, "+00:00");
