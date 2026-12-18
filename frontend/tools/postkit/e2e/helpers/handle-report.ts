import { CONTAINERS, TABLE_CLEARANCE, type HandleProbe } from "./handle-probe";

const expectedDx = (probe: HandleProbe) =>
	probe.type === "table" ? -TABLE_CLEARANCE : 0;

export const probeReport = (probes: HandleProbe[], tolerance: number) => ({
	wrong: probes.filter(
		(probe) =>
			probe.count !== 1 ||
			probe.resolved !== "self" ||
			CONTAINERS.includes(probe.type),
	),
	offset: probes.filter(
		(probe) =>
			Math.abs(probe.dy) > tolerance ||
			Math.abs(probe.dx - expectedDx(probe)) > tolerance,
	),
	kinds: [...new Set(probes.map((probe) => probe.kind))].sort(),
	scopes: [...new Set(probes.map((probe) => probe.scope))].sort(),
});
