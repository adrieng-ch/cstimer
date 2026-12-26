<script lang="ts" module>
    import { kernel } from "../kernel.js";
    import { storage } from "../lib/storage.js";
    import { scramble } from "../scramble/scramble.js";
    import StatSummary from "./StatSummary.svelte";
    import { stats } from "./stats.js";
    import { summarize } from "./summary";
    import { TimeStat } from "./timestat.js";

    interface Session {
        name: string;
        opt?: { scrType?: string };
    }

    // Outside the component, as choices and results stay when the tool is closed
    const ANY = "*";
    const DAYS = [-1, 1, 7, 30, 365];
    const dayNames = STATS_XSESSION_DATE.split("|");
    let name = $state(ANY);
    let days = $state(-1);
    let type = $state(ANY);
    let summary = $state.raw<ReturnType<typeof summarize>>();

    let times: any[] = [];
    let roundMilli = 1;
    let timeStat: any = new TimeStat([], 0, timeAt);

    function timeAt(i: number) {
        const [penalty, time] = times[i][0];
        return penalty == -1 ? -1 : Math.trunc((penalty + time) / roundMilli) * roundMilli;
    }

    export function setAvgSizes(sizes: number[]) {
        timeStat = new TimeStat(sizes, 0, timeAt);
    }

    const sessions = (): Record<string, Session> => JSON.parse(kernel.getProp("sessionData"));
    const typeOf = (session: Session) => session.opt?.scrType || "333";

    async function calculate() {
        roundMilli = kernel.getProp("useMilli") ? 1 : 10;
        const since = days == -1 ? -1 : Math.trunc(Date.now() / 1000) - days * 86400;
        const all = sessions();
        const wanted = [name, type];
        const found: any[] = [];
        for (let rank = 1; rank <= Math.trunc(kernel.getProp("sessionN")); rank++) {
            const index = stats.getSessionManager().rank2idx(rank);
            const session = all[index];
            if ((wanted[0] == ANY || session.name == wanted[0]) && (wanted[1] == ANY || typeOf(session) == wanted[1])) {
                for (const time of (await storage.get(index)) as any[]) {
                    if ((time[3] || 0) >= since) {
                        found.push(time);
                    }
                }
            }
        }
        times = stats.getSortedTimesByDate(found);
        timeStat.reset(times.length);
        summary = summarize(
            timeStat,
            times.reduce((sum, time) => sum + time[0][1], 0),
        );
    }
</script>

<script lang="ts">
    let { version }: { version: number } = $props();

    const list = $derived((void version, Object.values(sessions())));
    const names = $derived([...new Set(list.map((session) => session.name))]);
    const types = $derived([...new Set(list.map(typeOf))]);

    // Forget a choice that is gone
    $effect.pre(() => {
        if (!names.includes(name)) {
            name = ANY;
        }
        if (!types.includes(type)) {
            type = ANY;
        }
    });
</script>

<div style="text-align: center; font-size: 0.7em;">
    <select bind:value={name}>
        <option value={ANY}>{STATS_XSESSION_NAME}</option>
        {#each names as option}<option value={option}>{option}</option>{/each}
    </select><select bind:value={days}>
        {#each DAYS as option, i}<option value={option}>{dayNames[i]}</option>{/each}
    </select><select bind:value={type}>
        <option value={ANY}>{STATS_XSESSION_SCR}</option>
        {#each types as option}<option value={option}>{scramble.getTypeName(option)}</option>{/each}
    </select>
    <span class="click" onclick={calculate}>{STATS_XSESSION_CALC}</span><br />
    {#if summary}
        <StatSummary {summary} onclick={(event) => stats.infoClick(timeStat, (i: number) => times[i], event)} />
    {/if}
</div>
