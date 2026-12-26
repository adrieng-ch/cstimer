<script lang="ts">
    import StatSummary from "./StatSummary.svelte";
    import { stats } from "./stats.js";
    import { summarize } from "./summary";

    let { version }: { version: number } = $props();

    const summary = $derived.by(() => {
        version;
        const table = stats.getTimesStatsTable();
        return summarize(table, stats.getTimesAgg().getTotalTime(), table.prettyFunc || undefined);
    });
</script>

<StatSummary
    {summary}
    style="text-align: center; font-size: 0.7em;"
    onclick={(event) => stats.infoClick(stats.getTimesStatsTable(), stats.timesAt, event)}
/>
