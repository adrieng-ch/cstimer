<!-- The options panel: every registered setting, one tab per module -->
<script lang="ts">
    import { tick } from "svelte";
    import { getProp, setProp, settings, Type, type Setting } from "./settings";
    import { nearColor } from "../lib/drawing.js";
    import { urlParam } from "../lib/page";

    let { version }: { version: number } = $props();

    const icons: Record<string, string> = {
        kernel: "\ue8ce",
        ui: "\ue60d",
        color: "\ueae9",
        timer: "\ue6b6",
        scramble: "\ue900",
        stats: "\ue9bb",
        tools: "\ue993",
        vrc: "\ue69d",
    };
    const debug = !!urlParam("debug");

    // Help texts, from the list in the about dialog
    const helpOf = (key: string) =>
        document.querySelector(`strong[data="opt_${key}"]`)?.parentElement?.innerHTML.split("</strong>. ")[1];

    const modules = $derived.by(() => {
        version;
        return Object.entries(MODULE_NAMES).map(([id, name]) => ({
            id,
            name,
            title: name.replace(/-?<br>-?/g, ""),
            rows: Object.entries(settings[id] ?? {})
                .filter(([, { type }]) => type >= 0 || debug)
                .map(([key, setting]) => ({ key, help: helpOf(key), ...setting, type: Math.max(setting.type, ~setting.type) })),
        }));
    });
    const value = (key: string) => (void version, getProp(key));

    function change(key: string, target: HTMLInputElement | HTMLSelectElement) {
        setProp(key, target.value);
        // a listener may have changed it back, which Svelte does not see as a change
        target.value = String(getProp(key));
    }

    function toggle(key: string, target: HTMLInputElement) {
        setProp(key, target.checked);
        target.checked = getProp(key);
    }

    function step(key: string, by: number, [, min, max]: any[]) {
        setProp(key, Math.min(Math.max(getProp(key) + by, min), max));
    }

    function enter(key: string, target: HTMLInputElement, [, min, max]: any[]) {
        if (/^\d+$/.test(target.value)) {
            setProp(key, Math.min(Math.max(+target.value, min), max));
        }
        target.value = getProp(key);
    }

    // Settings with several colors have them after each other, 4 characters each
    const splitColors = (colors: string): string[] => colors.match(/#[0-9a-fA-F]{3}/g) ?? [];

    function changeColor(key: string, index: number, color: string) {
        setProp(key, splitColors(getProp(key)).with(index, nearColor(color)).join(""));
    }

    let openHelp = $state<string[]>([]);

    // Tabs
    const headings: Record<string, HTMLElement> = $state({});
    let scroller: HTMLElement;
    let selected = $state("kernel");
    let scrollTop = 0;
    const offsetOf = (id: string) => headings[id].getBoundingClientRect().top - scroller.getBoundingClientRect().top;

    function selectTab(id: string) {
        selected = id;
        setTimeout(() => (scroller.scrollTop += offsetOf(id) - 2));
    }

    function scrolled() {
        scrollTop = scroller.scrollTop;
        selected = modules.findLast(({ id }) => offsetOf(id) < 50)?.id ?? "kernel";
    }

    /** To call before the panel is shown, and again after: a hidden element does not scroll. */
    export async function prepare() {
        openHelp = [];
        await tick();
        scroller.scrollTop = scrollTop;
    }
</script>

{#snippet control(key: string, { type, label, values }: Setting)}
    {#if type == Type.checkbox}
        <label><input type="checkbox" name={key} checked={value(key)} onclick={(e) => toggle(key, e.currentTarget)} />{@html label}</label>
    {:else if type == Type.select}
        {@html label}:
        <select name={key} value={String(value(key))} onchange={(e) => change(key, e.currentTarget)}>
            {#each values[1] as option, i}<option value={String(option)}>{values[2][i]}</option>{/each}
        </select>
    {:else if type == Type.range}
        {@html label}({values[1]}~{values[2]})<span style="white-space: nowrap;"
            ><input type="button" style="width: 1.5em;" value="-" name={key} onclick={() => step(key, -1, values)} /><input
                type="text"
                maxlength="4"
                name={key}
                value={value(key)}
                onchange={(e) => enter(key, e.currentTarget, values)}
            /><input type="button" style="width: 1.5em;" value="+" name={key} onclick={() => step(key, 1, values)} /></span
        >
    {:else if type == Type.color}
        {@html label}: <input type="color" name={key} value={value(key)} onchange={(e) => change(key, e.currentTarget)} />
    {:else if type == Type.colors}
        {@html label}: {#each splitColors(value(key)) as color, i}<input
                type="color"
                name={key}
                class="mulcolor"
                value={nearColor(color, 0, true)}
                onchange={(e) => changeColor(key, i, e.currentTarget.value)}
            />{/each}
    {:else if debug}
        {@html label} ({key}): <input type="text" name={key} readonly value={value(key)} />
    {:else}
        {@html label}
    {/if}
{/snippet}

<table class="options">
    <tbody>
        <tr>
            <td>
                {#each modules as { id, name } (id)}
                    <div class={["tab", { enable: id == selected }]} onclick={() => selectTab(id)}>
                        <span class="icon" style="font-size:1em;">{icons[id]}</span><span>{@html name}</span>
                    </div>
                {/each}
            </td>
            <td class="tabValue">
                <div class="noScrollBar" bind:this={scroller} onscroll={scrolled}>
                    <table class="opttable">
                        <tbody>
                            {#each modules as { id, title, rows } (id)}
                                <tr bind:this={headings[id]}>
                                    <th><span class="icon">{icons[id]}</span> {title}</th>
                                    <th class="sr">{PROPERTY_SR}</th>
                                    <th class="sr"><span class="icon">&#xe9bb;</span></th>
                                </tr>
                                {#each rows as { key, help, ...setting } (key)}
                                    <tr>
                                        <td colspan="2">
                                            {@render control(key, setting)}{#if help !== undefined}<span
                                                    class="click opthelp"
                                                    onclick={() =>
                                                        (openHelp = openHelp.includes(key)
                                                            ? openHelp.filter((other) => other != key)
                                                            : [...openHelp, key])}
                                                    >{#if openHelp.includes(key)}<br />{/if}&nbsp;[?] {#if openHelp.includes(key)}{@html help}{/if}</span
                                                >{/if}
                                        </td>
                                        <td class="sr">
                                            {#if setting.session & 1}
                                                <input
                                                    type="checkbox"
                                                    name="sr_{key}"
                                                    checked={value("sr_" + key)}
                                                    onclick={(e) => toggle("sr_" + key, e.currentTarget)}
                                                />
                                            {/if}
                                        </td>
                                    </tr>
                                {/each}
                            {/each}
                            <tr style="height: 10em;"></tr>
                        </tbody>
                    </table>
                </div>
            </td>
        </tr>
    </tbody>
</table>
