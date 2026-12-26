<!-- The moves of a solution, to reveal one by one if that option is on -->
<script lang="ts">
    import { kernel } from "../kernel.js";

    let { moves }: { moves: string[] } = $props();

    const stepwise: boolean = kernel.getProp("solSpl");
    let shown = $state(0);
    let complete = $state(!stepwise);

    function showNext() {
        shown++;
        complete = shown >= moves.length;
    }
</script>

<span
    >{#each moves as move, i}<span style:display={complete || i < shown ? null : "none"}>&nbsp;{move}</span
        >{/each}{#if !complete}<span class="click" onclick={showNext}>[+1]</span><span
            class="click"
            onclick={() => (complete = true)}>[{moves.length}f]</span
        >{/if}</span
>
