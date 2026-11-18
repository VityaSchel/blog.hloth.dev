type LeaveGuardTarget = {
	isDirty: () => boolean;
	flush: () => Promise<void>;
	beacon: () => void;
};

export const installLeaveGuard = (target: LeaveGuardTarget) => {
	const beforeUnload = (event: BeforeUnloadEvent) => {
		if (!target.isDirty()) return;
		void target.flush();
		event.preventDefault();
	};
	const pageHide = () => target.beacon();
	const visibility = () => {
		if (document.visibilityState === "hidden") void target.flush();
	};
	window.addEventListener("beforeunload", beforeUnload);
	window.addEventListener("pagehide", pageHide);
	document.addEventListener("visibilitychange", visibility);
	return () => {
		window.removeEventListener("beforeunload", beforeUnload);
		window.removeEventListener("pagehide", pageHide);
		document.removeEventListener("visibilitychange", visibility);
	};
};
