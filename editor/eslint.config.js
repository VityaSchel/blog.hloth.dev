import globals from "globals";

import { defineConfig } from "eslint/config";
import prettier from "eslint-config-prettier";

import js from "@eslint/js";
import ts from "typescript-eslint";
import svelte from "eslint-plugin-svelte";

/** @type { import("eslint").Linter.Config[] } */
export default defineConfig(
	{ ignores: ["node_modules"] },
	{
		files: ["**/*.js"],
		...js.configs.recommended,
	},
	...ts.configs.recommended,
	...svelte.configs.recommended.map((config) => ({
		...config,
		files: config.files || ["**/*.svelte"],
	})),
	prettier,
	{
		languageOptions: {
			globals: { ...globals.browser, ...globals.node },
		},
		rules: {
			"no-undef": "off",
		},
	},
	{
		files: ["**/*.svelte", "**/*.svelte.ts", "**/*.svelte.js"],
		languageOptions: {
			parserOptions: {
				projectService: true,
				extraFileExtensions: [".svelte"],
				parser: ts.parser,
			},
		},
		rules: {
			"svelte/no-navigation-without-resolve": "off",
		},
	},
);
