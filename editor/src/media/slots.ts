export const SEND_LIMIT = 2;

type Start = (done: () => void, report: (ahead: number) => void) => void;

export type Sender = { ahead: number; onServer: boolean };

type Ticket = {
	run: () => void;
	onAhead: (ahead: number) => void;
	last: number;
};

export const sendersAhead = (senders: Sender[]) => {
	const reached = senders.filter((sender) => sender.onServer);
	if (!reached.length) return senders.length;
	const furthest = Math.max(...reached.map((sender) => sender.ahead));
	return senders.length + Math.max(0, furthest - (reached.length - 1));
};

export const createSlots = (limit = SEND_LIMIT) => {
	const active = new Set<Sender>();
	const waiting: Ticket[] = [];
	const notify = () => {
		const base = sendersAhead([...active]);
		for (const [index, ticket] of waiting.entries()) {
			const ahead = base + index;
			if (ahead === ticket.last) continue;
			ticket.last = ahead;
			ticket.onAhead(ahead);
		}
	};
	const launch = (start: Start) => {
		const sender: Sender = { ahead: 0, onServer: false };
		active.add(sender);
		let finished = false;
		const done = () => {
			if (finished) return;
			finished = true;
			active.delete(sender);
			waiting.shift()?.run();
			notify();
		};
		const report = (ahead: number) => {
			if (finished) return;
			sender.ahead = ahead;
			sender.onServer = true;
			notify();
		};
		start(done, report);
	};
	const take = (start: Start, onAhead: (ahead: number) => void = () => {}) => {
		if (active.size < limit) {
			launch(start);
			return () => undefined;
		}
		const ticket: Ticket = { run: () => launch(start), onAhead, last: -1 };
		waiting.push(ticket);
		notify();
		return () => {
			const index = waiting.indexOf(ticket);
			if (index < 0) return;
			waiting.splice(index, 1);
			notify();
		};
	};
	return { take };
};

const shared = createSlots();

export const takeSlot = shared.take;
