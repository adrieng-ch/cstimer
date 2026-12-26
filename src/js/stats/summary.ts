import { kernel } from "../kernel.js";
import { stats } from "./stats.js";

// Labels, some with a placeholder, see STATS_STRING
const [best, current, worst, , solves, , meanOf, avgOf, , mean, , , total] = STATS_STRING.split("|");

/** What StatSummary.svelte shows of a TimeStat. */
export function summarize(table: any, totalTime: number, [pretty, prettyAvg] = [kernel.pretty, kernel.pround]) {
    const cell = (avg: number, dev: number) => `${prettyAvg(avg)} (σ=${stats.trim(dev, 2)})`;
    const [dnfs, sessionMean] = table.getAllStats();
    const averages: { label: string; type: string; current: string; best: string }[] = [];
    table.avgSizes.forEach((n: number, i: number) => {
        const size = Math.abs(n); // negative sizes are means
        if (table.timesLen >= size) {
            averages.push({
                label: (n < 0 ? meanOf : avgOf).replace("%mk", String(size)),
                type: (n < 0 ? "m" : "a") + i,
                current: cell(table.lastAvg[i][0], table.lastAvg[i][1]),
                best: cell(table.bestAvg(i, 0), table.bestAvg(i, 1)),
            });
        }
    });
    return {
        labels: { best, current, worst },
        solves:
            solves.replace("%d", `${table.timesLen - dnfs}/${table.timesLen}`) +
            ", " +
            mean.replace("%v", prettyAvg(sessionMean)),
        total: total.replace("%d", kernel.pretty(totalTime)),
        best: pretty(table.bestTime),
        worst: pretty(table.worstTime),
        averages,
    };
}
