<script lang="ts" module>
    // Outside the component, as the choice stays when the tool is closed
    let useNiss = $state(false);
</script>

<script lang="ts">
    import { thistlethwaite } from "./thistlethwaite.js";
    import { tools } from "./tools.js";

    let { version }: { version: number } = $props();

    const STEPS = ["EO", "DR", "HTR", "OK"];
    const SOLUTIONS = 5;
    const { fillStepsCandidates, toPrettyStyle } = thistlethwaite;

    const scramble = $derived.by(() => {
        version;
        const text: string = tools.getCurScramble()[1];
        return tools.isPuzzle("333") && /^[URFDLB 2']+$/.test(text) ? text : undefined;
    });
    let openStep = $state(-1);
    // Per step the solutions found, the one in use first
    let candidates = $state.raw<string[][]>([]);

    function solve(chosen: string[]) {
        candidates = fillStepsCandidates(scramble, chosen, useNiss, true, SOLUTIONS);
    }

    $effect.pre(() => {
        version;
        useNiss;
        openStep = -1;
        if (scramble) {
            solve([]);
        }
    });

    function choose(step: number, solution: string) {
        // later steps depend on it, so they are solved again
        solve([...candidates.slice(0, step).map(([used]) => used), solution]);
        openStep = step;
    }
</script>

{#if scramble}
    <table class="table">
        <tbody>
            <tr>
                <th>Step</th><th>Solution</th>
                <th><label>NISS<input type="checkbox" bind:checked={useNiss} /></label></th>
            </tr>
            {#each STEPS as name, step}
                <tr>
                    <td>{name}</td>
                    <td style="text-align:left" colspan="2">
                        {#if step == openStep}
                            <span>{toPrettyStyle(candidates[step][0])}</span>
                            {#each candidates[step].slice(1) as solution}
                                <br /><span class="click" onclick={() => choose(step, solution)}>{toPrettyStyle(solution)}</span>
                            {/each}
                        {:else}
                            <span class="click" onclick={() => (openStep = step)}>{toPrettyStyle(candidates[step][0])}</span>
                        {/if}
                    </td>
                </tr>
            {/each}
        </tbody>
    </table>
{:else}
    {IMAGE_UNAVAILABLE}
{/if}
