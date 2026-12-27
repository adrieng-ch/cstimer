<script lang="ts">
    import { onMount } from "svelte";
    import { kernel } from "../kernel.js";
    import { pretty } from "../stats/report";
    import { canStart, choose, close, open, optionsAt, showMyResults, showResults, start, submit, updateList, view } from "./competition.svelte";
    import PlayerId from "./PlayerId.svelte";

    onMount(() => {
        open();
        return close;
    });

    const isChosen = $derived(view.chosen.length > 1);
    const isRunning = $derived(view.types.length > 0);
    const isComplete = $derived(isRunning && view.solves.length == view.types.length);
    const canUseMain = $derived(isChosen && (isRunning ? isComplete && !view.isSubmitted : canStart()));
</script>

<div style="font-size: 0.75em; text-align: center;">
    <div><PlayerId /></div>
    {#if view.listButton}<input type="button" value={view.listButton} onclick={updateList} />{/if}
    <div>
        {#each view.chosen as name, level}<select
                style="max-width: unset;"
                value={name}
                onchange={(event) => choose(level, event.currentTarget.value)}
                >{#each optionsAt(level) as option (option)}<option value={option}>{option}</option>{/each}</select
            >{/each}
    </div>
    <div class="noScrollBar" style="max-height: 8em; overflow-y: auto;">
        {#if view.results}
            <table class="table">
                <tbody>
                    <tr><th></th><th>{view.results.title}</th><th>ao5</th><th>bo5</th><th>Results</th></tr>
                    {#each view.results.rows as { name, wcaId, isMe, average, best, times }, i}
                        <tr>
                            <td>{i + 1}</td>
                            <svelte:element this={isMe ? "th" : "td"}
                                >{name}{#if wcaId}<a target="_blank" href="https://www.worldcubeassociation.org/persons/{wcaId}">{wcaId}</a
                                    >{/if}</svelte:element
                            >
                            <td>{kernel.pretty(average)}</td><td>{kernel.pretty(best)}</td>
                            <td
                                >{#each times as { text, url }}{#if url}<a target="_blank" class="click" href={url}>{text}</a>{:else}{text}{/if}{" "}{/each}</td
                            >
                        </tr>
                    {/each}
                </tbody>
            </table>
        {:else if isChosen}
            {#each view.types as type, i}{i + 1}. {view.solves[i] ? pretty(view.solves[i][0]) : type}<br />{/each}
        {/if}
    </div>
    <input
        type="button"
        value={isComplete || (view.isSubmitted && !isRunning) ? OLCOMP_SUBMIT : OLCOMP_START}
        disabled={!canUseMain}
        onclick={isRunning ? submit : start}
    />
    <input type="button" value={OLCOMP_VIEWRESULT} disabled={!isChosen} onclick={showResults} />
    <label><input type="checkbox" bind:checked={view.withAnonymous} />{OLCOMP_WITHANONYM}</label>
    <input type="button" value={OLCOMP_VIEWMYRESULT} onclick={showMyResults} />
</div>
