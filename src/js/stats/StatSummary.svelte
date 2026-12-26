<!-- The data attributes are for stats.infoClick, to be called by onclick -->
<script lang="ts">
    import type { summarize } from "./summary";

    interface Props {
        summary: ReturnType<typeof summarize>;
        style?: string;
        onclick: (event: MouseEvent) => void;
    }
    let { summary, style, onclick }: Props = $props();

    const { labels } = $derived(summary);
</script>

<div {style} {onclick}>
    <span class="click" data="tt">{summary.solves}</span><br /><span>{summary.total}</span><br />{labels.best}:
    <span class="click" data="bs">{summary.best}</span> | {labels.worst}:
    <span class="click" data="ws">{summary.worst}</span><br />
    {#if summary.averages.length}
        <table class="table">
            <tbody>
                <tr><td></td><td>{labels.current}</td><td>{labels.best}</td></tr>
                {#each summary.averages as row (row.type)}
                    <tr>
                        <td>{row.label}</td>
                        <td><span class="click" data="c{row.type}">{row.current}</span></td>
                        <td><span class="click" data="b{row.type}">{row.best}</span></td>
                    </tr>
                {/each}
            </tbody>
        </table>
    {/if}
</div>
