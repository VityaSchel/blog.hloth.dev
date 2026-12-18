import { existsSync } from "node:fs";
import path from "node:path";
import type { Plan } from "./plan";

const identifier = (fileName: string, prefix: string) =>
	prefix + path.basename(fileName, path.extname(fileName)).replace(/\W/g, "");

export const importName = (plan: Plan) =>
	identifier(plan.output, plan.kind === "video" ? "video" : "img");

export const landedPoster = (plan: Plan, outputs: readonly string[]) => {
	if (plan.kind !== "video") return undefined;
	const name = path.basename(plan.posterOutput);
	const poster = outputs.find((output) => path.basename(output) === name);
	return poster && existsSync(poster) ? name : undefined;
};

export const snippetFor = (
	plan: Plan,
	outputs: readonly string[] = [],
): string => {
	const name = importName(plan);
	if (plan.kind === "video") {
		const poster = landedPoster(plan, outputs);
		const posterProp = poster ? ` poster={${name}Poster}` : "";
		return [
			`import ${name} from "./${path.basename(plan.output)}";`,
			`import ${name}Hvc1 from "./${path.basename(plan.hevcOutput)}";`,
			...(poster ? [`import ${name}Poster from "./${poster}";`] : []),
			"",
			`<Video src={${name}} srcHvc1={${name}Hvc1}${posterProp} alt="" />`,
		].join("\n");
	}
	return [
		`import ${name} from "./${path.basename(plan.output)}";`,
		"",
		`<Image src={${name}} alt="" />`,
	].join("\n");
};
