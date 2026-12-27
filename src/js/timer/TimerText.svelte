<script lang="ts">
    import type { TimerView } from "./lcd.svelte";

    let { content }: { content: TimerView["main"] } = $props();
</script>

{@html content.html}{#if content.labels}<div class="insplabel">&#59062;</div><div class="difflabel" style:color={content.labels.color}
        >{content.labels.difference}</div
    >{/if}
