<script lang="ts">
    import type { TimerView } from "./lcd.svelte";

    let { view }: { view: TimerView } = $props();
</script>

<div id="avgstr" style:display={view.averageVisible ? null : "none"}>
    {#each view.averages as { html, onclick }, i}{#if i}<br />{/if}<span class={{ click: onclick }} {onclick}>{@html html}</span>{/each}
</div>
