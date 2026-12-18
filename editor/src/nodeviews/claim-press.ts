export const claimPress = (event: Event) => {
	event.preventDefault();
	const root = event.target instanceof Node ? event.target.ownerDocument : null;
	if (event.type !== "mousedown" || !root) return;
	const release = (next: Event) => {
		if (next.type === "mouseup") next.preventDefault();
		root.removeEventListener("mouseup", release, true);
		root.removeEventListener("mousedown", release, true);
	};
	root.addEventListener("mouseup", release, true);
	root.addEventListener("mousedown", release, true);
};
