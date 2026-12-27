<script lang="ts">
    import { mathlib } from "../lib/mathlib.js";
    import { card, changeComment, changePenalty, deleteSolve, replay } from "./card.svelte";
    import { copy, pretty, prettyFull, prettyPhases } from "./report";

    const penalties: [string, number][] = [["OK", 0], ["+2", 2000], ["DNF", -1]];

    function copySolve() {
        const [times, scramble, comment, date] = card.solve!;
        const note = comment ? `[${comment}]` : "";
        copy(`${prettyFull(times)}${note}   ${scramble}   @${mathlib.time2str(date)}`, LGHINT_SOLVCOPY, LGHINT_COPYFAIL);
    }
</script>

<div style="text-align:center; font-family: initial;" style:font-size={card.isTool ? "0.8em" : "1.2em"}>
    {#if card.solve}
        {@const [times, scramble, comment, date, moves] = card.solve}
        <span style="font-size:2.5em;">{pretty(times, true)}</span><br />{prettyPhases(times)}<br /><span class="click" onclick={copySolve}
            >{" "}&#128203;{" "}</span
        >{#each penalties as [name, penalty]}|<span class="click" onclick={() => changePenalty(card.index, penalty)}>{" "}{name}{" "}</span
            >{/each}|{" "}<input type="button" value="X" onclick={() => deleteSolve(card.index)} /><br />
        <table style="display:inline-block;">
            <tbody>
                <tr>
                    <td>{STATS_COMMENT}</td>
                    <td>
                        <input
                            type="text"
                            style="width: 8em;"
                            value={comment}
                            onchange={(event) => changeComment(card.index, event.currentTarget.value)}
                        />
                    </td>
                </tr>
                <tr>
                    <td><span class="click" onclick={() => copy(scramble, LGHINT_SCRCOPY, LGHINT_COPYFAIL)}>{SCRAMBLE_SCRAMBLE}</span></td>
                    <td><input type="text" readonly style="width: 8em;" value={scramble} /></td>
                </tr>
                <tr>
                    <td>{STATS_DATE}</td>
                    <td><input type="text" readonly style="width: 8em;" value={mathlib.time2str(date)} /></td>
                </tr>
                {#if moves}
                    <tr>
                        <td><span class="click" onclick={() => replay(card.solve!)}>{STATS_REVIEW}</span></td>
                        <td><input type="text" readonly style="width: 8em;" value={JSON.stringify(moves)} /></td>
                    </tr>
                {/if}
            </tbody>
        </table>
    {/if}
</div>
