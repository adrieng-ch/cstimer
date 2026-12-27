import { flushSync } from "svelte";
import { kernel } from "../kernel.js";
import { mathlib } from "../lib/mathlib.js";
import { getProp, setProp } from "../ui/settings";
import { headers, phaseTimes, pretty, prettyFull } from "./report";
import { countPhases, getMean, getMetrics, getSource, prettyOf, session, solveAt } from "./solves";
import { TimeStat } from "./timestat.js";
import { askText, contentHeight } from "../lib/page";

const PAGE = 50;

interface Cell {
    text: string;
    /** Was a personal best */
    best?: boolean;
}
interface Row {
    index: number;
    hasComment: boolean;
    time: string;
    /** The value, when the statistics are not about the times */
    value: string;
    best: boolean;
    averages: (Cell | undefined)[];
    phases: string[];
}

export const view = $state({
    rows: [] as Row[],
    hasMore: false,
    newestBelow: false,
    /** The titles of the times and the averages. The list can be in the order of one of them */
    titles: [] as string[],
    phases: 0,
    totals: { solves: "", mean: "", sum: "", phases: [] as string[] },
    summary: undefined as ReturnType<typeof summarize> | undefined,
    hideOptions: false,
    sessions: [] as { index: number; name: string }[],
    current: -1,
    clears: true,
    // The parts whose size matters
    options: undefined as HTMLElement | undefined,
    summaryBox: undefined as HTMLElement | undefined,
    scroller: undefined as HTMLElement | undefined,
    totalsRow: undefined as HTMLElement | undefined,
    titleRow: undefined as HTMLElement | undefined,
});

export const lengths = () => session.columns.map(Math.abs);
export const averageName = (size: number) => (size > 0 ? "ao" : "mo") + Math.abs(size);

let pattern: RegExp | undefined;
let patternText = "";
// The order, if it is not the newest first: by times (0) or by one of the averages (1, 2)
let sorting: { column: number; order: number[]; position: number[] } | undefined;
// The solve that comes next when more are shown, -1: none
let next = -1;

const first = () => (sorting ? (sorting.order[0] ?? -1) : session.solves.length - 1);
const following = (index: number) => (sorting ? (sorting.order[sorting.position[index] + 1] ?? -1) : index - 1);

function setRows(rows: Row[]) {
    view.rows = rows;
    view.hasMore = next >= 0;
}

function rowOf(index: number): Row {
    const [times, , comment] = solveAt(index);
    const { recent, table, columns } = session;
    const [prettyTime, prettyAverage] = prettyOf();
    recent.genStats();
    return {
        index,
        hasComment: !!comment,
        time: pretty(times),
        value: getSource()[0] == "t" ? "" : prettyTime(table.timeAt(index)).split(" ")[0],
        best: recent.isBestAvg(2, index),
        averages: columns.map((size, i) => {
            const length = Math.abs(size);
            const start = index - length + 1;
            const average = table.runAvgMean(start, length, 0, size > 0 ? undefined : 0);
            return average && { text: prettyAverage(average[0][0]), best: recent.isBestAvg(i, start) };
        }),
        phases: session.phases > 1 ? phaseTimes(times).concat(Array(session.phases).fill("-")).slice(0, session.phases) : [],
    };
}

function matches(index: number) {
    const [times, scramble, comment, date] = solveAt(index);
    return !pattern || [prettyFull(times), scramble, comment, mathlib.time2str(date)].some((text) => pattern!.exec(text));
}

export function scrollToNewest() {
    flushSync();
    view.scroller!.scrollTop = view.newestBelow ? view.scroller!.scrollHeight : 0;
}

export function showMore() {
    const rows: Row[] = [];
    while (next >= 0 && rows.length < PAGE) {
        if (matches(next)) {
            rows.push(rowOf(next));
        }
        next = following(next);
    }
    setRows([...view.rows, ...rows]);
}

/** Back to one page */
export function showLess() {
    if (view.rows.length > PAGE) {
        next = view.rows[PAGE].index;
        setRows(view.rows.slice(0, PAGE));
    }
}

function clearFilter() {
    pattern = sorting = undefined;
    patternText = "";
}

/** Everything anew */
export function updateList() {
    countPhases();
    if (sorting && sorting.order.length != session.solves.length) {
        clearFilter();
    }
    view.phases = session.phases;
    view.newestBelow = getProp("statinv");
    view.titles = [STATS_TIME, ...session.columns.map(averageName)].map((title, i) => title + (sorting?.column == i ? "*" : ""));
    next = first();
    view.rows = [];
    showMore();
    updateTotals();
    scrollToNewest();
}

export function updateTotals() {
    const count = session.solves.length;
    const [dnfs, mean] = session.table.getAllStats();
    const [prettyTime, prettyAverage] = prettyOf();
    view.totals = {
        solves: `${count - dnfs}/${count}`,
        mean: prettyAverage(mean),
        sum: getProp("statssum") ? prettyTime(count == dnfs ? 0 : (count - dnfs) * mean) : "",
        phases: session.phases > 1 ? Array.from({ length: session.phases }, (_, i) => kernel.pround(getMean(i + 1))) : [],
    };
}

/** The last solve is new. */
export function addRow() {
    if (pattern || sorting) {
        clearFilter();
        updateList();
    } else {
        setRows([rowOf(session.solves.length - 1), ...view.rows]);
        updateTotals();
        showLess();
        scrollToNewest();
    }
}

function refresh(from: number, to: number) {
    view.rows = view.rows.map((row) => (row.index >= from && row.index < to ? rowOf(row.index) : row));
}

export const updateRow = (index: number) => refresh(index, index + 1);

/** A solve changed, and so do the averages with it. */
export function updateRowsFrom(index: number) {
    refresh(index, index + Math.max(...lengths()));
    updateTotals();
}

/** * and ? stand for any text and any character. */
export function askPattern() {
    const input: string | null = askText(STATS_FILTERPAT + ": (23*, 15.1*, comments, scrambles, date)");
    if (input == null || input == patternText) {
        return;
    }
    patternText = input;
    const source = input
        .replace(/[.\\+*?\[\^\]$(){}=!<>|:\-]/g, "\\$&")
        .replace(/\\\*/g, ".*")
        .replace(/\\\?/g, ".");
    pattern = input ? new RegExp(source, "g") : undefined;
    updateList();
}

/** By a column, the best first. Again for the usual order */
export function sortBy(column: number) {
    if (sorting?.column == column) {
        sorting = undefined;
    } else {
        const compare = TimeStat.dnfsort;
        const order = session.solves.map((_, index) => index);
        if (column == 0) {
            const { table } = session;
            order.sort((a, b) => compare(table.timeAt(a), table.timeAt(b)));
        } else {
            const size = session.columns[column - 1];
            const before = Math.abs(size) - 1; // the first ones have no average
            const averages = session.recent.runAvgMean(0, order.length, before + 1, size > 0 ? undefined : 0);
            order.sort((a, b) =>
                Math.max(a, b) < before ? 0
                : Math.min(a, b) < before ? (a > b ? -1 : 1)
                : compare(averages[a - before][0], averages[b - before][0]),
            );
        }
        const position: number[] = [];
        order.forEach((index, i) => (position[index] = i));
        sorting = { column, order, position };
    }
    updateList();
}

function getSources(): [string, string][] {
    const phases = session.phases == 1 ? 0 : session.phases;
    return [
        ["t", STATS_TIME],
        ...Array.from({ length: phases }, (_, i): [string, string] => [`p${i + 1}`, `P.${i + 1}`]),
        ...getMetrics().map(([key, name]): [string, string] => ["m" + key, name]),
    ];
}

/** The table of the current and the best averages */
function summarize() {
    const { table, sizes } = session;
    const count = session.solves.length;
    const [prettyTime, prettyAverage] = prettyOf();
    const targets = getProp("statthres", false) && table.getThres();
    const withBest = getProp("statbpa", false);
    const withWorst = getProp("statwpa", false);
    const [bests, worsts] = withBest || withWorst ? table.getBWPA() : [];
    // Data is for infoClick
    const rows: { title: string; data: string; current?: string; best?: string; more: (string | undefined)[] }[] = [];
    sizes.forEach((size: number, i: number) => {
        const length = Math.abs(size);
        const isComplete = count >= length;
        if (!isComplete && !(count == length - 1 && (withBest || withWorst))) {
            return;
        }
        const target = isComplete && targets ? targets[i] : undefined;
        rows.push({
            title: averageName(size),
            data: (size < 0 ? "m" : "a") + i,
            current: isComplete ? prettyAverage(table.lastAvg[i][0]) : undefined,
            best: isComplete ? prettyAverage(table.bestAvg(i, 0)) : undefined,
            more: [
                ...(targets ? [target == undefined ? undefined : target == -1 ? "N/A" : target < 0 ? "\u221e" : prettyTime(target)] : []),
                ...(withBest ? [prettyAverage(bests[i])] : []),
                ...(withWorst ? [size < 0 ? undefined : prettyAverage(worsts[i])] : []),
            ],
        });
    });
    return {
        sources: getSources(),
        source: getSource(),
        titles: [...(targets ? [headers.target] : []), ...(withBest ? ["BPA"] : []), ...(withWorst ? ["WPA"] : [])],
        time: count ? { current: prettyTime(table.timeAt(count - 1)), best: prettyTime(table.bestTime) } : undefined,
        rows,
    };
}

export function updateSummary() {
    if (!getProp("statsum")) {
        view.summary = undefined;
        resize();
        return;
    }
    session.table.getAllStats();
    if (!getSources().some(([source]) => source == getSource())) {
        setProp("statsrc", "t"); // which updates this too
        return;
    }
    view.summary = summarize();
    resize();
}

/** The list takes the height that is left. */
export function resize() {
    flushSync();
    const scroller = view.scroller!;
    if (document.documentElement.classList.contains("m")) {
        const rows = contentHeight(view.totalsRow!) + contentHeight(view.titleRow!) * 2;
        scroller.style.height = Math.max(contentHeight(view.summaryBox!), rows) + "px";
    } else if (scroller.offsetParent) {
        const above = (view.hideOptions ? 0 : view.options!.offsetHeight) + view.summaryBox!.offsetHeight;
        const room = Math.trunc(contentHeight(document.getElementById("stats")!) - above - 5);
        scroller.style.height = Math.max(room - scroller.offsetHeight + contentHeight(scroller), 0) + "px";
    }
}
