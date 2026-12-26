<script lang="ts">
    import { kernel } from "../kernel.js";
    import { stats } from "./stats.js";

    let { version }: { version: number } = $props();

    // Labels, some with a placeholder, see STATS_STRING
    const [best, current, worst, , solves, , meanOf, avgOf, , mean, , , total] = STATS_STRING.split("|");

    const view = $derived.by(() => {
        version;
        const table = stats.getTimesStatsTable();
        const [dnfs, sessionMean] = table.getAllStats();
        const [pretty, prettyAvg] = table.prettyFunc || [kernel.pretty, kernel.pround];
        const cell = (avg: number, dev: number) => `${prettyAvg(avg)} (σ=${stats.trim(dev, 2)})`;
        const averages = table.avgSizes.flatMap((n: number, i: number) => {
            const size = Math.abs(n);
            // negative sizes are means
            const type = n < 0 ? "m" : "a";
            return table.timesLen < size
                ? []
                : {
                      label: (n < 0 ? meanOf : avgOf).replace("%mk", String(size)),
                      type: type + i,
                      current: cell(table.lastAvg[i][0], table.lastAvg[i][1]),
                      best: cell(table.bestAvg(i, 0), table.bestAvg(i, 1)),
                  };
        });
        return {
            solves:
                solves.replace("%d", `${table.timesLen - dnfs}/${table.timesLen}`) +
                ", " +
                mean.replace("%v", prettyAvg(sessionMean)),
            total: total.replace("%d", kernel.pretty(stats.getTimesAgg().getTotalTime())),
            best: pretty(table.bestTime),
            worst: pretty(table.worstTime),
            averages,
        };
    });

    function click(event: MouseEvent) {
        stats.infoClick(stats.getTimesStatsTable(), stats.timesAt, event);
    }
</script>

<!-- infoClick reads the data attributes -->
<div style="text-align: center; font-size: 0.7em;" onclick={click}>
    <span class="click" data="tt">{view.solves}</span><br /><span>{view.total}</span><br />{best}:
    <span class="click" data="bs">{view.best}</span> | {worst}:
    <span class="click" data="ws">{view.worst}</span><br />
    {#if view.averages.length}
        <table class="table">
            <tbody>
                <tr><td></td><td>{current}</td><td>{best}</td></tr>
                {#each view.averages as row (row.type)}
                    <tr>
                        <td>{row.label}</td>
                        <td><span class="click" data="c{row.type}">{row.current}</span></td>
                        <td><span class="click" data="b{row.type}">{row.best}</span></td>
                    </tr>
                {/each}
            </tbody>
        </table>
    {/if}
</div>
