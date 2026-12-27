import { kernel } from "../kernel.js";
import { getProp } from "../ui/settings";
import { regExtraInfo, type Solve } from "./solves";

const digits = () => (getProp("useMilli") ? 3 : 2);

/** The numbers in the comment, from which FMC and the like can have statistics */
const numberIn = (comment: string, index: number) => {
    const found = (comment || "").match(/[0-9]+(\.[0-9]+)?/g)?.[index];
    return found ? parseFloat(found) * 1000 : -1;
};

/** A result of multi blind like 5/8 as one number, where a better result is less: the score,
 * then the time, then the cubes that were solved */
function multiBlind([times, , comment]: Solve) {
    const [solved, tried] = ((comment || "").match(/[0-9]+/g) ?? []).map(Number);
    if (times[0] < 0 || !(tried >= 0) || solved < 2 || solved > tried || solved * 2 < tried || tried >= 255) {
        return -1;
    }
    const time = ~~(times[0] + times[1]);
    return (255 - (solved * 2 - tried)) * 1024 + time / 2 ** 26 + solved / 2 ** 34;
}

function prettyMultiBlind(value: number) {
    if (value < 0) {
        return "DNF";
    } else if (value > 255 * 1024 + 1) {
        return "N/A";
    }
    const score = 255 - Math.floor(value) / 1024;
    const solved = (value * 2 ** 34) & 0xff;
    const time = ~~((value % 1) * 2 ** 26);
    return `${solved}/${solved * 2 - score} ${kernel.pretty(time).split(".")[0]}`;
}

for (let i = 0; i < 5; i++) {
    regExtraInfo("comment" + i, (solve) => numberIn(solve[2], i), [
        STATS_COMMENT + (i + 1),
        (value) => (value >= 0 ? (value * 1e-3).toFixed(digits()).replace(/\.?0+$/, "") : "N/A"),
        (value) => (value >= 0 ? (value * 1e-3).toFixed(digits()) : "DNF"),
    ]);
}
regExtraInfo("commentmbld", multiBlind, [
    "MBLD",
    prettyMultiBlind,
    (value) => (value >= 0 ? (255 - Math.floor(value) / 1024).toFixed(digits()) : "DNF"),
]);
