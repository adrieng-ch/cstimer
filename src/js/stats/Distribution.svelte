<script lang="ts">
    import { kernel } from "../kernel.js";
    import { stats } from "./stats.js";

    let { version }: { version: number } = $props();

    // Per bar: how many solves are in it, how many are below its upper end, and up to
    // which solve all are, that is how many solves this has been so for
    const rows = $derived.by(() => {
        version;
        const table = stats.getTimesStatsTable();
        const range = table.getMinMaxInt();
        if (!range) {
            return [];
        }
        const step = range[2];
        const max = Math.trunc(range[0] / step);
        const min = Math.trunc(range[1] / step);
        const base = stats.getTimesAgg().getDistribution();
        const count: Record<number, number> = {};
        const keep: Record<number, number> = {};
        for (const key in base.cnt) {
            const bar = Math.trunc(+key / (step / base.unit));
            count[bar] = (count[bar] || 0) + base.cnt[key];
            keep[bar] = Math.max(keep[bar] || 0, base.last[key] + 1);
        }
        const most = Math.max(0, ...Object.values(count));
        keep[max + 1] = base.last[-1] === undefined ? 0 : base.last[-1] + 1;
        for (let i = max; i > min; i--) {
            keep[i] = Math.max(keep[i + 1], keep[i] || 0);
        }
        const digits = step >= 1000 ? /[^.]+(?=\.)/ : /[^.]+\.\d/;
        const label = (i: number): string => kernel.pretty(i * step).match(digits)[0];
        const width = label(max).length;
        let below = 0;
        const result: {
            from: string;
            to: string;
            count: number;
            countWidth: number;
            below: string;
            belowWidth: number;
        }[] = [];
        for (let i = min; i <= max; i++) {
            if (!count[i]) {
                continue;
            }
            below += count[i];
            result.push({
                from: label(i).padStart(width, "\xa0"),
                to: label(i + 1).padStart(width, "\xa0"),
                count: count[i],
                countWidth: (count[i] / most) * 5,
                below: `${table.timesLen - keep[i + 1]}/${below}`,
                belowWidth: (below / table.timesLen) * 5,
            });
        }
        return result;
    });
</script>

<div>
    {#if rows.length}
        <table style="border:none;">
            <tbody>
                {#each rows as row (row.from)}
                    <tr>
                        <td>{row.from}+</td>
                        <td><span class="cntbar" style="width: {row.countWidth}em;">{row.count}</span></td>
                        <td>&nbsp;&lt;{row.to}</td>
                        <td><span class="cntbar" style="width: {row.belowWidth}em; white-space: nowrap;">{row.below}</span></td>
                    </tr>
                {/each}
            </tbody>
        </table>
    {/if}
</div>
