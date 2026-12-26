<script lang="ts" module>
    import { kernel } from "../kernel.js";
    import { mathlib } from "../lib/mathlib.js";
    import { pat3x3 } from "../lib/pat3x3.js";
    import { scramble_333 } from "../scramble/scramble_333_edit.js";
    import { tools } from "./tools.js";

    export const SCRAMBLE_TYPE = "nocache_333patspec";
    const ALL_STATES = 43252003274489856000;
    const PRESETS = {
        "3x3x3": mathlib.SOLVED_FACELET,
        Empty: "****U********R********F********D********L********B****",
        "U&D": "UUUUUUUUU****R********F****DDDDDDDDD****L********B****",
    };

    // Outside the component, as scrambles use the pattern when the tool is closed too
    let editor: any;
    let params: any = [[0, 0], [0, 0]];
    let count = $state(0);

    function calculate(pattern: string) {
        params = pat3x3.calcPattern(pattern);
        count = params[0][0] * params[1][0] + params[0][1] * params[1][1];
    }

    /** Returns whether the browser can show the editor. */
    export function createEditor() {
        editor = pat3x3.createFaceletEditor({
            presets: PRESETS,
            colors: { U: "#fff", R: "#f00", F: "#0d0", D: "#ff0", L: "#fa0", B: "#00f", "*": "#777" },
            selColor: "*",
            palette: "URFDLB****",
            stateRE: /^[URFDLB*]{54}$/,
            noCenter: true,
            onChange: calculate,
        });
        editor?.setState(PRESETS["U&D"]);
        return !!editor;
    }

    export function getScramble() {
        const generate = (): string => pat3x3.genPattern.apply(null, params);
        let state = count == 0 ? mathlib.SOLVED_FACELET : generate();
        if (count <= 1 && state == mathlib.SOLVED_FACELET) {
            return scramble_333.getRandomScramble();
        }
        while (state == mathlib.SOLVED_FACELET) {
            state = generate();
        }
        return (scramble_333.genFacelet(state) as string).replace(/ +/g, " ");
    }

    function formatChance(chance: number) {
        if (chance == 0) {
            return "0";
        }
        return chance < 1e-3 ? chance.toExponential(3) : Math.round(chance * 1000000) / 10000 + "%";
    }
</script>

<script lang="ts">
    let { version }: { version: number } = $props();

    const available = $derived((void version, tools.isPuzzle("333")));
    const inUse = $derived((void version, kernel.getProp("scrType") == SCRAMBLE_TYPE));
    const chance = $derived(count / ALL_STATES);
</script>

{#if available}
    <!-- the editor is not a component yet -->
    <table>
        <tbody>
            <tr>
                <td {@attach (cell) => cell.append(editor.getSelectPre()[0])}></td>
                <td>
                    <span class={{ click: !inUse }} onclick={() => inUse || kernel.setProp("scrType", SCRAMBLE_TYPE)}>
                        p={formatChance(chance)}{#if chance < 1e-8}<br />N={count > 1e8 ? count.toExponential(3) : count}{/if}
                    </span>
                </td>
            </tr>
            <tr><td colspan="2" {@attach (cell) => cell.append(editor.getCanvas()[0])}></td></tr>
        </tbody>
    </table>
{:else}
    {IMAGE_UNAVAILABLE}
{/if}
