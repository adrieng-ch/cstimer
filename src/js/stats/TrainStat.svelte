<script lang="ts" module>
    import { kernel } from "../kernel.js";
    import { scrMgr } from "../scramble/scramble.js";
    import { stats } from "./stats.js";
    import { TimeStat } from "./timestat.js";
    import { methods } from "./training";

    const AUTO = "AUTO";
    // Outside the component, as the choice stays when the tool is closed
    let choice = $state(AUTO);

    /** The cases of a method that were solved, with their times in ms */
    function getCases(method: string) {
        const names: string[] = scrMgr.getExtra(methods[method].type, 0);
        const solvesOf: number[][] = [];
        for (let i = stats.getTimesStatsTable().timesLen - 1; i >= 0; i--) {
            const info = stats.getExtraInfo("scramcase_" + method, i);
            if (info) {
                (solvesOf[info[0]] ??= []).push(i);
            }
        }
        return names.flatMap((name, id) => {
            const solves = solvesOf[id];
            if (!solves) {
                return [];
            }
            const timeStat: any = new TimeStat([], solves.length, (i: number) => stats.timeAt(solves[i]));
            const [dnfs, mean] = timeStat.getAllStats();
            const done = solves.length - dnfs;
            return done ? { id, name, done, tried: solves.length, best: timeStat.bestTime as number, mean: mean as number } : [];
        });
    }
</script>

<script lang="ts">
    let { version }: { version: number } = $props();

    const method = $derived.by(() => {
        version;
        const type = kernel.getProp("scrType", "333");
        return choice != AUTO ? choice : Object.keys(methods).find((key) => methods[key].type == type);
    });
    const cases = $derived((void version, method ? getCases(method) : []));
    const slowest = $derived(Math.max(...cases.map((c) => c.mean)));
    const drawCase = $derived(method && scrMgr.getExtra(methods[method].type, 2));
</script>

{#snippet bar(width: number, type: string)}
    <span class="cntbar {type}" style="height:0.25em;float:left;border:none;width:{width}%;">&nbsp;</span>
{/snippet}

<div style="font-size:0.9em;">
    <table class="table">
        <tbody>
            <tr>
                <th colspan="2" style="padding:0;">
                    <select bind:value={choice}>
                        <option value={AUTO}>{TOOLS_TRAINSTAT_AUTO}</option>
                        {#each Object.entries(methods) as [key, { label }]}
                            <option value={key}>{label ?? key}</option>
                        {/each}
                    </select>
                </th>
                <th>N</th><th>best</th><th>mean</th>
            </tr>
            {#each cases as { id, name, done, tried, best, mean } (method + " " + id)}
                <tr>
                    <td rowspan="2" style="padding-bottom:0;padding-top:0;">{name}</td>
                    <td rowspan="2" style="padding:0;width:2em;">
                        <img alt="" style="width: 2em; height: 2em; display: block;" {@attach (img) => drawCase(id, globalThis.$(img))} />
                    </td>
                    <td rowspan="2" style="padding-bottom:0;padding-top:0;">{done}/{tried}</td>
                    <td colspan="4" style="padding:0;">
                        {@render bar((best / slowest) * 100, "")}{@render bar(((mean - best) / slowest) * 100, "sty2")}
                    </td>
                </tr>
                <tr>
                    <td style="padding-bottom:0;padding-top:0;">{kernel.pretty(best)}</td>
                    <td style="padding-bottom:0;padding-top:0;">{kernel.pround(mean)}</td>
                </tr>
            {:else}
                <tr><td colspan="5">{method ? TOOLS_RECONS_NODATA : TOOLS_TRAINSTAT_UNSUPPORTED}</td></tr>
            {/each}
        </tbody>
    </table>
</div>
