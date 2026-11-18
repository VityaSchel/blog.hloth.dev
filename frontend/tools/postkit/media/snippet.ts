import path from "node:path";
import type { Plan } from "./plan";

const identifier = (fileName: string, prefix: string) =>
	prefix + path.basename(fileName, path.extname(fileName)).replace(/\W/g, "");

export const importName = (plan: Plan) =>
	identifier(plan.output, plan.kind === "video" ? "video" : "img");

export const snippetFor = (plan: Plan): string => {
	const name = importName(plan);
	if (plan.kind === "video") {
		return [
			`import ${name} from "./${path.basename(plan.output)}";`,
			`import ${name}Hvc1 from "./${path.basename(plan.hevcOutput)}";`,
			"",
			`<Video src={${name}} srcHvc1={${name}Hvc1} alt="" />`,
		].join("\n");
	}
	return [
		`import ${name} from "./${path.basename(plan.output)}";`,
		"",
		`<Image src={${name}} alt="" />`,
	].join("\n");
};
