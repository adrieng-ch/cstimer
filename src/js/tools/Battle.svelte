<script lang="ts">
    import { onMount } from "svelte";
    import { pretty } from "../stats/report";
    import { close, join, leave, open, view } from "./battle.svelte";
    import PlayerId from "./PlayerId.svelte";

    onMount(() => {
        open();
        return close;
    });

    const [ROOM, JOIN] = TOOLS_BATTLE_HEAD.split("|");
    const [RANK, STATUS, TIME] = TOOLS_BATTLE_TITLE.split("|");
    const STATUSES = ["READY", "INSPECT", "SOLVING", "SOLVED", "LOSS"];
    const statusNames = TOOLS_BATTLE_STATUS.split("|");

    const players = $derived.by(() => {
        if (!view.room) {
            return [];
        }
        const { players, solves, cur } = view.room;
        const [number] = cur;
        const hasSolved = solves.some(({ solveId }) => solveId == number);
        return players
            .toSorted((a, b) => b.elo - a.elo)
            .map(({ accountId, elo, status }) => {
                const isSolved = status == "SOLVED";
                const solve = solves.findLast((solve) => solve.accountId == accountId && solve.solveId == (isSolved ? number : number - 1));
                // with an account of the WCA: what it is, and its name
                const [, wcaId] = accountId.split("|");
                return {
                    wcaId,
                    name: accountId.length > 10 ? `${accountId.slice(0, 4)}...${accountId.slice(-3)}` : accountId,
                    elo,
                    status: statusNames[STATUSES.indexOf(status)] ?? "???",
                    time: solve ? pretty(solve.time, true) : "N/A",
                    isOld: hasSolved && !isSolved,
                };
            });
    });
</script>

<div style="font-size: 0.75em; text-align: center;">
    <div style:display={view.room ? "none" : null}><PlayerId /></div>
    <table class="table">
        <tbody>
            <tr>
                <td colspan="5"
                    >{ROOM}: {#if view.room}<span>{view.room.roomId}</span>&nbsp;<span class="click" onclick={leave}>[X]</span>{:else}<span
                            class="click"
                            onclick={join}>{JOIN}</span
                        >&nbsp;{/if}</td
                >
            </tr>
            <tr><td colspan="2">{RANK}</td><td>ELO</td><td>{STATUS}</td><td>{TIME}</td></tr>
            {#if !view.room}
                <tr><td colspan="5" style="width:0;">{@html TOOLS_BATTLE_INFO}</td></tr>
            {/if}
            {#each players as { wcaId, name, elo, status, time, isOld }, i}
                <tr>
                    <td>{i + 1}</td><td>{#if wcaId}<b>{wcaId}</b>{:else}{name}{/if}</td><td>{elo}</td><td>{status}</td><td
                        >{#if isOld}<span style="color:#888">{time}</span>{:else}{time}{/if}</td
                    >
                </tr>
            {/each}
        </tbody>
    </table>
</div>
