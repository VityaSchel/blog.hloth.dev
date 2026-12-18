import { expect, type Page } from "@playwright/test";
import { controlViolations } from "./invariants-controls";
import { surfaceViolations } from "./invariants-surfaces";
import { textViolations } from "./invariants-text";
import { invariantInput, type Violation } from "./invariant-types";

const CHECKS = [surfaceViolations, controlViolations, textViolations];

const script = `(input) => [${CHECKS.map((check) => `(${check.toString()})(input)`).join(", ")}].flat()`;

export const invariantViolations = (page: Page, capture: string[]) =>
	page.evaluate(
		`(${script})(${JSON.stringify(invariantInput(capture))})`,
	) as Promise<Violation[]>;

export const formatViolations = (violations: Violation[]) =>
	violations
		.map(({ rule, target, detail }) => `${rule}: ${target}: ${detail}`)
		.join("\n");

export const waived = (violation: Violation, waive: Record<string, string>) =>
	Object.keys(waive).some((key) => {
		const [rule, target] = key.split(/:\s*/, 2);
		return (
			rule === violation.rule && (!target || violation.target.includes(target))
		);
	});

export const expectInvariants = async (
	page: Page,
	capture: string[],
	label: string,
	waive: Record<string, string> = {},
) => {
	const found = await invariantViolations(page, capture);
	const violations = found.filter((violation) => !waived(violation, waive));
	expect
		.soft(
			violations,
			`invariants for ${label}:\n${formatViolations(violations)}`,
		)
		.toEqual([]);
	return found.filter((violation) => waived(violation, waive));
};
