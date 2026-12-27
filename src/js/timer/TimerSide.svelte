<script lang="ts">
    import Average from "./Average.svelte";
    import type { TimerView } from "./lcd.svelte";
    import TimerText from "./TimerText.svelte";

    let { view }: { view: TimerView } = $props();
</script>

<div class={{ activetimer: view.atSide, insp: view.inspection }} style:color={view.color}>
    <TimerText content={view.side} />
</div>
<div style="line-height:0.6em;">
    {#if view.phases.length}
        <div style="font-size: 0.65em">
            {#each view.phases as time, i}{#if i}<br />{/if}{@html (i ? "+" : "=") + time}{/each}
        </div>
    {/if}{view.note}
</div>
{#if view.review}
    <div style="position:relative;font-size:0.3em;">
        <span class="click" style="position:relative;z-index:20;font-family:Arial;" onclick={view.review.onclick}
            >{view.review.turns}{#if view.review.tps}<br />{view.review.tps}{/if}</span
        >
    </div>
{/if}
{#if view.averageAtSide}<Average {view} />{/if}
