<script lang="ts">
    import { groupBy, manager, operate, type Row } from "./sessions.svelte";

    const [RENAME, CREATE, SPLIT, MERGE, DELETE, SORT, MERGE_DEDUPE] = STATS_SSMGR_OPS.split("|");

    const operationsOf = (row: Row) => [
        ["rename", RENAME],
        ["create", CREATE],
        ...(row.isCurrent
            ? [
                  ["split", SPLIT],
                  ["sort", SORT],
              ]
            : [
                  ["merge", MERGE],
                  ["mergeDedupe", MERGE_DEDUPE],
              ]),
        ["delete", DELETE],
        ["export", STATS_EXPORTCSV],
    ];
</script>

{#snippet grouped(title: string, by: "name" | "scramble", rowspan?: number)}
    <th class="click" {rowspan} onclick={() => groupBy(manager.grouping == by ? "" : by)}>{manager.grouping == by ? "[+]" : "[-]"} {title}</th>
{/snippet}

{#snippet arrow(row: Row, isEnd: boolean, operation: string, text: string)}
    {#if isEnd}<td></td>{:else}<td class="click" onclick={() => operate(operation, row.index)}>{text}</td>{/if}
{/snippet}

{#snippet menu(row: Row, colspan?: number)}
    <td class="seltd" {colspan}>
        <select
            onchange={(event) => {
                const { value } = event.currentTarget;
                event.currentTarget.value = "";
                if (value) {
                    operate(value, row.index);
                }
            }}
        >
            <option value="">...</option>
            {#each operationsOf(row) as [operation, name]}<option value={operation}>{name}</option>{/each}
        </select>
    </td>
{/snippet}

<table class="table ssmgr">
    <tbody>
        <tr class="mhide">
            {@render grouped(STATS_SSMGR_NAME, "name")}
            <th>{STATS_SOLVE}</th><th>{STATS_AVG}</th><th>{STATS_DATE}</th>
            {@render grouped(SCRAMBLE_SCRAMBLE, "scramble")}
            <th>P.</th><th colspan="3">OP</th>
        </tr>
        <!-- on a phone, two lines for each -->
        <tr class="mshow t">
            {@render grouped(STATS_SSMGR_NAME, "name", 2)}
            <th>{STATS_SOLVE}</th>
            {@render grouped(SCRAMBLE_SCRAMBLE, "scramble")}
            <th colspan="2" rowspan="2">OP</th>
        </tr>
        <tr class="mshow b"><th>{STATS_AVG}</th><th>{STATS_DATE} & P.</th></tr>
        {#each manager.groups as group}
            {#if !group.isOpen}
                <tr class={{ selected: group.hasCurrent }}>
                    <td class="click" colspan="9" style="text-align:left;" onclick={() => (group.isOpen = true)}
                        >{group.hasCurrent ? "*" : ""}{group.title}</td
                    >
                </tr>
            {:else}
                {#each group.rows as row (row.index)}
                    <tr class={["mhide", { selected: row.isCurrent }]}>
                        <td class="click" onclick={() => operate("choose", row.index)}>{row.name}</td>
                        <td>{row.solves}</td><td>{row.mean}</td><td>{row.date}</td><td>{row.scramble}</td><td>{row.phases}</td>
                        {@render arrow(row, row.isFirst, "up", "\u2191")}{@render arrow(row, row.isLast, "down", "\u2193")}
                        {@render menu(row)}
                    </tr>
                    <tr class={["mshow t", { selected: row.isCurrent }]}>
                        <td class="click" rowspan="2" onclick={() => operate("choose", row.index)}>{row.name}</td>
                        <td>{row.solves}</td><td>{row.scramble}</td>
                        {@render arrow(row, row.isFirst, "up", "\u2191")}{@render arrow(row, row.isLast, "down", "\u2193")}
                    </tr>
                    <tr class={["mshow b", { selected: row.isCurrent }]}>
                        <td>{row.mean}</td><td>{row.date}&nbsp;{row.phases}P.</td>
                        {@render menu(row, 2)}
                    </tr>
                {/each}
            {/if}
        {/each}
    </tbody>
</table>
