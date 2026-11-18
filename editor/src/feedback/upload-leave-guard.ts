type LeaveTarget = Pick<
	EventTarget,
	"addEventListener" | "removeEventListener"
>;

export const installUploadLeaveGuard = (
	working: () => boolean,
	target: LeaveTarget = window,
) => {
	const beforeUnload = (event: Event) => {
		if (working()) event.preventDefault();
	};
	target.addEventListener("beforeunload", beforeUnload);
	return () => target.removeEventListener("beforeunload", beforeUnload);
};
