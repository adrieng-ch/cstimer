<!-- A tool that lists solutions of the current 3x3x3 scramble -->
<script lang="ts">
    import Solution from "./Solution.svelte";
    import { tools } from "./tools.js";

    interface Line {
        label: string;
        moves: string[];
    }
    let { version, solve }: { version: number; solve: (scramble: string) => Line[] } = $props();

    const lines = $derived((void version, tools.isPuzzle("333") ? solve(tools.getCurScramble()[1]) : undefined));
</script>

{#if lines}
    {#key lines}
        {#each lines as { label, moves }}
            <span class="sol">{label}<Solution {moves} /></span><br />
        {/each}
    {/key}
{:else}
    {IMAGE_UNAVAILABLE}
{/if}
