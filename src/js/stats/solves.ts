import { kernel } from "../kernel.js";
import { getProp } from "../ui/settings";
import { TimeAgg } from "./timeagg.js";
import { TimeStat } from "./timestat.js";

/** [[penalty, time, ...when the phases before the last one ended], scramble, comment, when it
 * started in seconds, [moves, puzzle]] */
export type Solve = [number[], string, string, number?, any[]?];
type Pretty = (time: number) => string;
interface Metric {
    name: string;
    pretty: [Pretty, Pretty];
}

/** The solves of the current session, with the statistics about them */
export const session = {
    solves: [] as Solve[],
    /** The most phases that a solve has */
    phases: 0,
    /** Negative ones are means */
    sizes: [-3, 5, 12, 50, 100, 1000],
    /** Statistics of the chosen source, with these sizes */
    table: undefined as any,
    /** Statistics of the times, with the two averages of the list */
    recent: undefined as any,
    aggregate: undefined as any,
    /** The averages in the list. Negative ones are means */
    columns: [5, 12] as [number, number],
};

let unit = 1;
// What was calculated of a solve, by key
let extras: (Record<string, any> | null)[] = [];
const calculations: Record<string, (solve: Solve, index: number) => any> = {};
const metrics: Record<string, Metric> = {};

export const solveAt = (index: number) => session.solves[index];

/** Phase 0 is the whole solve. -1: DNF */
export function phaseTimeAt(phase: number, index: number) {
    const [times] = session.solves[index] || [[-1, 1]];
    if (times[0] == -1 || times.length <= phase) {
        return -1;
    }
    const at = times.length - phase;
    const time = phase == 0 ? times[0] + times[1] : times[at] - (times[at + 1] || 0);
    return unit * ~~(time / unit);
}

export const timeAt = (index: number) => phaseTimeAt(0, index);

session.table = new TimeStat(session.sizes, 0, timeAt);
session.recent = new TimeStat(session.columns, 0, timeAt);
session.aggregate = new TimeAgg(solveAt, (index: number) => session.table.timeAt(index));

const all = () => [session.table, session.recent, session.aggregate];

export function recalculate() {
    for (const statistics of all()) {
        statistics.reset(session.solves.length);
    }
}

export function setUnit(milliseconds: number) {
    unit = milliseconds;
}

export function setSolves(solves: Solve[]) {
    session.solves = solves;
    extras = [];
    recalculate();
}

export function addSolve(solve: Solve) {
    session.solves.push(solve);
    extras.push(null);
    for (const statistics of all()) {
        statistics.pushed();
    }
}

/** Removes solves, or changes one, which also has to forget what was calculated of it. */
export function editSolves(index: number, removed: number, change?: () => void) {
    // Near the end, the statistics can go back to there
    const goBack = index >= 0.7 * session.solves.length;
    if (goBack) {
        all().forEach((statistics) => statistics.toLength(index));
    }
    if (removed) {
        session.solves.splice(index, removed);
        extras.splice(index, removed);
    }
    if (change) {
        change();
        extras[index] = null;
    }
    if (goBack) {
        all().forEach((statistics) => statistics.toLength(session.solves.length));
    } else {
        recalculate();
    }
}

export function setComment(index: number, comment: string) {
    session.solves[index][2] = comment;
    extras[index] = null;
}

export function countPhases() {
    session.phases = session.solves.reduce((most, [times]) => Math.max(most, times.length - 1), 1);
}

export function getMean(phase: number) {
    let sum = 0;
    let count = 0;
    session.solves.forEach(([times], index) => {
        if (times[0] != -1 && times.length > phase) {
            sum += phaseTimeAt(phase, index);
            count++;
        }
    });
    return count ? sum / count : -1;
}

/** With info [name, for a time, for an average] it is a source for the statistics too. */
export function regExtraInfo(key: string, calculate: (solve: Solve, index: number) => any, info?: [string, Pretty, Pretty?]) {
    calculations[key] = calculate;
    if (info) {
        metrics[key] = { name: info[0], pretty: [info[1], info[2] || info[1]] };
    }
}

export function getExtraInfo(key: string, index: number) {
    if (index >= session.solves.length || !(key in calculations)) {
        return;
    }
    const known = (extras[index] ??= {});
    if (!(key in known)) {
        known[key] = calculations[key](solveAt(index), index);
    }
    return known[key];
}

/** Those that one of the last 10 solves has, as [key, name] */
export function getMetrics(): [string, string][] {
    const last = Array.from({ length: Math.min(session.solves.length, 10) }, (_, i) => session.solves.length - 1 - i);
    return Object.entries(metrics)
        .filter(([key]) => last.some((index) => getExtraInfo(key, index) != -1))
        .map(([key, { name }]) => [key, name]);
}

/** t: times, p1: a phase, mkey: a metric */
export const getSource = (): string => getProp("statsrc", "t");

const plain: [Pretty, Pretty] = [kernel.pretty, kernel.pround];

/** How to show a time and an average of the source */
export const prettyOf = (statistics = session.table): [Pretty, Pretty] => statistics.prettyFunc || plain;

export function rebuildTable() {
    const source = getSource();
    const key = source.slice(1);
    const read =
        source[0] == "p" ? (index: number) => phaseTimeAt(~~key, index)
        : source[0] == "m" ? (index: number) => getExtraInfo(key, index)
        : timeAt;
    session.table = new TimeStat(session.sizes, session.solves.length, read);
    session.table.prettyFunc = (source[0] == "m" && metrics[key]?.pretty) || plain;
}

export function rebuildRecent() {
    session.recent = new TimeStat(session.columns, session.solves.length, timeAt);
}

export function sortByDate(solves: Solve[], dedupe = false): Solve[] {
    const date = (solve?: Solve) => solve?.[3] || 0;
    return [...solves]
        .sort((a, b) => date(a) - date(b))
        .filter((solve, i, sorted) => !dedupe || !date(solve) || i == 0 || date(solve) != date(sorted[i - 1]));
}
