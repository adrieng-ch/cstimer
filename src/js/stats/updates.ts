import { kernel } from "../kernel.js";
import { pushSignal } from "../ui/signals";
import { averageName, scrollToNewest, updateList, updateSummary } from "./list.svelte";
import { showSolves } from "./report";
import { session, solveAt } from "./solves";

const listeners: Record<string, (message: any[]) => void> = {};
// Until the solves are there, there is nothing to show
let hasSolves = false;

/** For what shows statistics: is called with what changed. */
export function regUtil(name: string, callback: (message: any[]) => void) {
    listeners[name] = callback;
}

export function setLoaded() {
    hasSolves = true;
}

export function updateSummaryIfLoaded() {
    if (hasSolves) {
        updateSummary();
    }
}

export function update(message: any[]) {
    if (hasSolves) {
        updateSummary();
        for (const callback of Object.values(listeners)) {
            callback(message);
        }
        sendAverages();
    }
}

/** Other solves, or statistics about something else */
export function updateAll() {
    updateList();
    update(["table"]);
    scrollToNewest();
}

/** The two averages next to the timer. With one solve too few, the best possible one */
function sendAverages() {
    const { recent, columns, solves } = session;
    const last = solves.length - 1;
    recent.genStats();
    const [possible] = recent.getBWPA();
    const averages = columns.map((size, i) => {
        const current = recent.lastAvg[i];
        const time = current ? current[0] : possible[i];
        const length = Math.abs(size);
        const name = !current && time ? `bp${size > 0 ? "a" : "m"}${length}` : averageName(size);
        return {
            text: `${name}: ${time ? kernel.pround(time) : "-"}`,
            range: current ? [last - length + 1, length, size < 0] : undefined,
        };
    });
    pushSignal("avg", [
        averages[0].text,
        averages[1].text,
        averages[0].range,
        averages[1].range,
        (start: number, count: number, isMean: boolean) => showSolves(recent, solveAt, start, count, isMean),
        solveAt(last),
        last == 0 ? null : solveAt(last - 1),
    ]);
}
