import { kernel } from "../kernel.js";
import { mathlib } from "../lib/mathlib.js";
import { logohint } from "../logohint.js";
import { getProp } from "../ui/settings";
import { prettyOf, session, type Solve } from "./solves";

type SolveAt = (index: number) => Solve | undefined;

// From STATS_STRING, some with a placeholder
const label = STATS_STRING.split("|");
const [BEST, CURRENT, WORST, GENERATED, SOLVES, SINGLE, MEAN_OF, AVERAGE_OF, AVERAGE, MEAN, TIMES, PERIOD] = label;
export const headers = { best: BEST, current: CURRENT, target: label[13] };

const text = document.createElement("textarea");
text.rows = 10;
text.readOnly = true;

export function pretty([penalty, time]: number[], showDNF = false): string {
    if (penalty == -1) {
        return "DNF" + (showDNF ? `(${kernel.pretty(time)})` : "");
    }
    return penalty == 0 ? kernel.pretty(time) : kernel.pretty(penalty + time) + "+";
}

/** The time of each phase, from the first one */
export function phaseTimes(times: number[]): string[] {
    return times
        .slice(1)
        .map((end, i) => kernel.pretty(end - (times[i + 2] || 0)))
        .reverse();
}

/** All of a time, like 12.00=4.00+3.00+5.00 */
export const prettyPhases = (times: number[]) => (times.length == 2 ? "" : "=" + phaseTimes(times).join("+"));
export const prettyFull = (times: number[]) => pretty(times, true) + prettyPhases(times);

export function trim(number: number, digits: number) {
    const value = Number.isFinite(number) ? number : 0;
    return (Math.round(value * 10 ** digits) / 10 ** digits).toFixed(digits);
}

export const copy = (value: string, hint: string, failed?: string) =>
    $.clipboardCopy(value).then(() => logohint.push(hint), failed && (() => logohint.push(failed)));

function describe(index: number, solve: Solve | undefined, isTrimmed: boolean) {
    if (!solve) {
        return "N/A";
    }
    let line = prettyFull(solve[0]) + (getProp("printComm") && solve[2] ? `[${solve[2]}]` : "");
    if (isTrimmed) {
        line = `(${line})`;
    }
    if (getProp("printScr")) {
        line += "   " + solve[1];
    }
    if (getProp("printDate")) {
        line += "   @" + mathlib.time2str(solve[3]);
    }
    return getProp("printScr") || getProp("printDate") ? `${index + 1}. ${line} \n` : line + ", ";
}

function heading(solveAt: SolveAt, start: number, count: number) {
    const date = (index: number) => mathlib.time2str(solveAt(index)?.[3]);
    const period = PERIOD.replace("%s", () => date(start)).replace("%e", () => date(start + count - 1));
    return mathlib.time2str(+new Date() / 1000, GENERATED) + (getProp("printDate") && count > 2 ? ` (${period})` : "");
}

function show(content: string, title: string, exportSolves: () => void) {
    const clear = () => (text.value = "");
    text.value = content;
    kernel.showDialog(
        [
            $(text),
            clear,
            undefined,
            clear,
            [STATS_EXPORTCSV, () => void exportSolves()],
            [COPY_LANG, () => void copy(content, COPY_LANG)],
        ],
        "stats",
        title,
    );
    text.select();
}

/** One solve, a mean or an average */
export function showSolves(statistics: any, solveAt: SolveAt, start: number, count: number, isMean: boolean) {
    if (statistics.timesLen == 0) {
        return;
    }
    let result = [0, [null], [null]];
    let trimmed: number[] = [];
    if (start + count != 0) {
        result = statistics.runAvgMean(start, count, 0, isMean ? 0 : undefined)[0];
        if (!isMean) {
            trimmed = statistics.getTrimList(start, count, result[2], result[3]);
        }
    }
    const what = count == 1 ? SINGLE : (isMean ? MEAN_OF : AVERAGE_OF).replace("%mk", String(count));
    const [prettyTime, prettyAverage] = prettyOf(statistics);
    const lines = Array.from({ length: count }, (_, i) =>
        describe(getProp("absidx") ? start + i : i, solveAt(start + i), trimmed.includes(i)),
    );
    const content = `${heading(solveAt, start, count)}\n${what}: ${(count == 1 ? prettyTime : prettyAverage)(result[0] as number)}\n\n${TIMES}\n${lines.join("")}`;
    show(content.slice(0, -2), STATS_CURROUND, () => exportCSV(statistics, solveAt, start, count));
}

export function showSession(statistics: any, solveAt: SolveAt, title = STATS_CURSESSION) {
    const [dnfs, mean] = statistics.getAllStats();
    const average = statistics.runAvgMean(0, session.solves.length)[0];
    const count: number = statistics.timesLen;
    const [prettyTime, prettyAverage] = prettyOf();
    const withDeviation = (name: string, value: number, deviation: number) =>
        `    ${name}: ${prettyAverage(value)} (σ = ${trim(deviation, 2)})`;
    const lines = [
        heading(solveAt, 0, count),
        SOLVES.replace("%d", `${count - dnfs}/${count}`) + "\n",
        SINGLE,
        `    ${BEST}: ${prettyTime(statistics.bestTime)}`,
        `    ${WORST}: ${prettyTime(statistics.worstTime)}\n`,
    ];
    session.sizes.forEach((size, i) => {
        if (count >= Math.abs(size)) {
            lines.push(
                (size < 0 ? MEAN_OF : AVERAGE_OF).replace("%mk", String(Math.abs(size))),
                withDeviation(CURRENT, statistics.lastAvg[i][0], statistics.lastAvg[i][1]),
                withDeviation(BEST, statistics.bestAvg(i, 0), statistics.bestAvg(i, 1)) + "\n",
            );
        }
    });
    lines.push(
        AVERAGE.replace("%v", prettyAverage(average[0])).replace("%sgm", trim(average[1], 2)).replace(/[{}]/g, ""),
        MEAN.replace("%v", prettyAverage(mean) + "\n"),
    );
    if (count) {
        const solves = Array.from({ length: count }, (_, i) => describe(i, solveAt(i), false));
        lines.push(TIMES, solves.join("").slice(0, -2));
    }
    show(lines.join("\n"), title, () => exportCSV(statistics, solveAt, 0, count));
}

const csvField = (value: unknown) => (/[;\n]/.test(String(value)) ? `"${String(value).replace(/"/g, '""')}"` : String(value));

export function exportCSV(statistics: any, solveAt: SolveAt, start: number, count: number) {
    if (statistics.timesLen == 0) {
        return;
    }
    const columns = Array.from({ length: session.phases }, (_, i) => `;P.${i + 1}`);
    const lines = ["No.;Time;Comment;Scramble;Date" + columns.join("")];
    for (let i = 0; i < count; i++) {
        const [times, scramble, comment, date] = solveAt(start + i)!;
        const phases = phaseTimes(times);
        const none = Array(Math.max(session.phases - phases.length, 0)).fill("");
        lines.push(
            [i + 1, pretty(times, true), comment || "", scramble, mathlib.time2str(date), ...phases, ...none].map(csvField).join(";"),
        );
    }
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([lines.join("\r\n")], { type: "text/csv" }));
    link.download = `csTimerExport_${mathlib.time2str(+new Date() / 1000, "%Y%M%D_%h%m%s")}.csv`;
    link.click();
}

/** For a click on an element with a data attribute: b(est), c(urrent) or w(orst), then s(ingle),
 * or m(ean) or a(verage) with the index of its size. tt: the session */
export function infoClick(statistics: any, solveAt: SolveAt, event: Event) {
    const [, which, type, index] = /^([bcwt])([smat])(\d*)$/.exec((event.target as Element).getAttribute("data") ?? "") ?? [];
    if (type == "t") {
        showSession(statistics, solveAt);
    } else if (type == "s") {
        const at = { b: statistics.bestTimeIndex, c: statistics.timesLen - 1, w: statistics.worstTimeIndex }[which];
        showSolves(statistics, solveAt, at, 1, true);
    } else if (type) {
        const size = Math.abs(session.sizes[+index]);
        const start = which == "b" ? statistics.bestAvg(+index, 4) : statistics.timesLen - size;
        showSolves(statistics, solveAt, start, size, type == "m");
    }
}
