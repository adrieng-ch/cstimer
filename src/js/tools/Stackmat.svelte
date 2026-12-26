<script lang="ts" module>
    import { mount } from "svelte";
    import { stackmat } from "../hardware/stackmat.js";
    import { kernel } from "../kernel.js";
    import StackmatDebug from "./StackmatDebug.svelte";

    const [debugTitle, , deviceLabel, unknown] = STACKMAT_DBG.split("|");
    const fields = STACKMAT_DBG_FIELDS.split("|");
    const [on, off, yes, no] = STACKMAT_DBG_VALS.split("|");

    // Outside the component, as they change while the tool is closed too
    let devices = $state.raw<[string, string][]>([]);
    let status = $state([`${fields[0]}:  ${unknown}`]);

    export async function updateDevices() {
        devices = [...(await stackmat.updateInputDevices())] as [string, string][];
    }

    export function updateStatus(value: any) {
        const values = [
            value.on ? on : off,
            Math.trunc(value.noise * 100) + "%",
            Math.trunc(Math.log10(value.power) * 100) / 10 + "dB",
            value.signalHeader,
            (value.leftHand ? "L" : " ") + (value.rightHand ? "R" : " "),
            value.running ? yes : no,
        ];
        status = values.map((text, i) => `${fields[i]}: ${text}`.replaceAll(" ", "\xa0"));
    }

    let debug: { div: HTMLElement; start(): void; stop(): void } | undefined;

    function showDebug() {
        if (!debug) {
            const div = document.createElement("div");
            debug = { div, ...mount(StackmatDebug, { target: div, props: { onsample: showDebug } }) };
        }
        const { div, start, stop } = debug;
        kernel.showDialog([globalThis.$(div), stop, stop, stop], "share", debugTitle, start);
    }

    function changeDevice(event: Event) {
        stackmat.stop();
        stackmat.init(undefined, (event.target as HTMLSelectElement).value, true);
        kernel.blur();
    }
</script>

<span>{#each status as line, i}{#if i}<br />{/if}{line}{/each}</span><br />{deviceLabel}:&nbsp;&nbsp;{#key devices}<select
        style="font-size: 1rem;"
        onchange={changeDevice}
    >
        {#each devices as [id, name]}<option value={id}>{name}</option>{/each}
    </select>{/key}<span class="click" style="font-family:iconfont;padding-left:0.5em;" onclick={showDebug}>&#xe69d;</span>
