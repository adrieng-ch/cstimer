<!-- The middle of the page. The cubes of virtual.ts and giiker.ts are next to this. -->
<script lang="ts">
    import Average from "./Average.svelte";
    import type { TimerView } from "./lcd.svelte";
    import TimerText from "./TimerText.svelte";

    let { view }: { view: TimerView } = $props();
</script>

<div
    id="lcd"
    class={{ activetimer: !view.atSide, insp: view.inspection }}
    style:color={view.color}
    style:display={view.enabled ? null : "none"}
    style:visibility={view.hidden ? "hidden" : null}
>
    <TimerText content={view.main} />
</div>
<textarea
    id="inputTimer"
    rows="1"
    bind:this={view.input}
    style:display={view.enabled ? "none" : null}
    onclick={(event) => event.currentTarget.select()}
></textarea>
{#if !view.averageAtSide}<Average {view} />{/if}
<div style:height="{view.training.height}px" style:display={view.training.visible ? null : "none"}>
    <img alt="" style="height:100%;display:inline-block;" bind:this={view.trainingImage} />
</div>
