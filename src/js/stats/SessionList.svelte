<!-- What is in the window of the session list -->
<script lang="ts">
    import { kernel } from "../kernel.js";
    import { getProp, setProp } from "../ui/settings";
    import { askPattern, lengths, showMore, sortBy, view } from "./list.svelte";
    import { headers, infoClick, showSession, showSolves } from "./report";
    import { chooseSession, clickButton, showManager } from "./sessions.svelte";
    import { showCard } from "./card.svelte";
    import { phaseTimeAt, session, solveAt } from "./solves";
    import { TimeStat } from "./timestat.js";

    const showSolve = (index: number) => showSolves(session.table, solveAt, index, 1, true);

    function showAverage(index: number, column: number) {
        const length = lengths()[column];
        showSolves(session.table, solveAt, index - length + 1, length, session.columns[column] < 0);
    }

    function showPhase(phase: number) {
        const statistics = new TimeStat(session.sizes, session.solves.length, (index: number) => phaseTimeAt(phase, index));
        showSession(statistics, solveAt, STATS_CURSPLIT.replace("%d", String(phase)));
    }

    function onscroll() {
        const { scrollHeight, scrollTop, clientHeight } = view.scroller!;
        if (scrollHeight - scrollTop < clientHeight + 5 && !view.newestBelow) {
            showMore();
        }
    }
</script>

{#snippet summaryValue(text: string, data: string)}
    <td class="times click" {data}>{text}</td>
{/snippet}

{#snippet totals()}
    <tr bind:this={view.totalsRow} style:font-size={view.totals.phases.length ? null : "1.2em"}>
        <th colspan="4" class="times" data="0" onclick={() => showSession(session.table, solveAt)}>
            {STATS_SOLVE}: {view.totals.solves}<br />{STATS_AVG}: {view.totals.mean}{#if view.totals.sum}<br />{STATS_SUM}: {view.totals
                    .sum}{/if}
        </th>
        {#each view.totals.phases as mean, i}
            <th class="times" data={String(i + 1)} onclick={() => showPhase(i + 1)}>{mean}</th>
        {/each}
    </tr>
{/snippet}

{#snippet titles()}
    <tr bind:this={view.titleRow}>
        <th class="click" onclick={askPattern}>&#8981;</th>
        {#each view.titles as title, column}
            <th class="click" onclick={() => sortBy(column)}>{title}</th>
        {/each}
        {#if view.phases > 1}
            {#each { length: view.phases }, i}<th>P.{i + 1}</th>{/each}
        {/if}
    </tr>
{/snippet}

{#snippet more()}
    <tr class="click" style:display={view.hasMore ? null : "none"} onclick={showMore}><th class="click" colspan="15">...</th></tr>
{/snippet}

{#snippet rows(shown: typeof view.rows)}
    {#each shown as row (row.index)}
        <tr>
            <td class="times" onclick={() => (getProp("rsfor1s") ? showSolve : showCard)(row.index)}>{row.hasComment ? "*" : ""}{row.index + 1}</td>
            <td class={["times", { pb: row.best }]} onclick={() => showCard(row.index)}>
                {#if row.value}<span style="opacity:0.5">{row.time}</span> {row.value}{:else}{row.time}{/if}
            </td>
            {#each row.averages as average, column}
                {#if average}
                    <td class={["times", { pb: average.best }]} onclick={() => showAverage(row.index, column)}>{average.text}</td>
                {:else}<td>-</td>{/if}
            {/each}
            {#each row.phases as time}<td>{time}</td>{/each}
        </tr>
    {/each}
{/snippet}

<div bind:this={view.options} style:display={view.hideOptions ? "none" : null}>
    <span class="click" onclick={showManager}>{STATS_SESSION}</span><select
        value={String(view.current)}
        onchange={(event) => {
            kernel.blur();
            chooseSession(event.currentTarget.value);
            event.currentTarget.value = String(view.current);
        }}
    >
        {#each view.sessions as { index, name } (index)}<option value={String(index)}>{name}</option>{/each}
        <option value="new">New..</option>
        <option value="del">Delete..</option>
    </select><input type="button" value={view.clears ? "X" : "+"} onclick={clickButton} />
</div><div class="statc" bind:this={view.summaryBox} style:display={view.summary ? "inline-block" : "none"}>
    <table class="sumtable table" onclick={(event) => infoClick(session.table, solveAt, event)}>
        <tbody>
            {#if view.summary}
                {@const { titles, sources, source, time, rows } = view.summary}
                <tr><th></th><th>{headers.current}</th><th>{headers.best}</th>{#each titles as title}<th>{title}</th>{/each}</tr>
                <tr>
                    <th style="padding:0">
                        {#if sources.length == 1}{STATS_TIME}{:else}
                            <select style="max-width:4em;" value={source} onchange={(event) => setProp("statsrc", event.currentTarget.value)}>
                                {#each sources as [key, name] (key)}<option value={key}>{name}</option>{/each}
                            </select>
                        {/if}
                    </th>
                    {#if time}{@render summaryValue(time.current, "cs")}{@render summaryValue(time.best, "bs")}{:else}<td>-</td><td>-</td>{/if}
                    {#each titles}<td>-</td>{/each}
                </tr>
                {#each rows as row (row.data)}
                    <tr>
                        <th>{row.title}</th>
                        {#if row.current != undefined && row.best != undefined}
                            {@render summaryValue(row.current, "c" + row.data)}{@render summaryValue(row.best, "b" + row.data)}
                        {:else}<td>-</td><td>-</td>{/if}
                        {#each row.more as text}<td class={{ times: text != undefined }}>{text ?? "-"}</td>{/each}
                    </tr>
                {/each}
            {/if}
        </tbody>
    </table>
</div><div class="stattl">
    <div class="myscroll" bind:this={view.scroller} {onscroll}>
        <table class="table">
            <tbody>
                {#if view.newestBelow}
                    {@render titles()}{@render more()}{@render rows(view.rows.toReversed())}{@render totals()}
                {:else}
                    {@render totals()}{@render titles()}{@render rows(view.rows)}{@render more()}
                {/if}
            </tbody>
        </table>
    </div>
</div>
