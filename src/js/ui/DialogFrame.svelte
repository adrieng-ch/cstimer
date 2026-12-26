<!-- The frame of the dialog, which dialog.svelte.ts fills and shows -->
<script lang="ts">
    import type { DialogView } from "./dialog.svelte";

    let { view }: { view: DialogView } = $props();
</script>

<div class={view.className} bind:this={view.element}>
    <table>
        <tbody>
            <tr style="height:0%;">
                <td>
                    <div class="title">
                        {#if view.corner}
                            <span class="click" style={view.corner.style} onclick={view.corner.action}>&nbsp;{view.corner.icon}&nbsp;</span>
                        {/if}{@html view.title}
                    </div>
                </td>
            </tr>
            <tr style="height:100%;">
                <td style="position:relative;"><div class={view.valueClass} bind:this={view.content}></div></td>
            </tr>
            <tr style="height:0%;">
                <td>
                    <div class="button">
                        {#each view.buttons as { label, action }}
                            <input type="button" class="buttonOK" value={label} onclick={action} />
                        {/each}
                    </div>
                </td>
            </tr>
        </tbody>
    </table>
</div>
