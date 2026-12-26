<script lang="ts" module>
    import { kernel } from "../kernel.js";
    import { mathlib } from "../lib/mathlib.js";
    import { logohint } from "../logohint.js";
    import { scramble } from "../scramble/scramble.js";

    // Outside the component, as the seed stays in use when the tool is closed
    let seed = $state<string>();
    let previous: any[] | undefined;

    function setSeed(value: string) {
        seed = value;
        previous ??= mathlib.getSeed();
        mathlib.setSeed(256, "syncseed" + value);
        scramble.setCacheEnable(false);
        kernel.pushSignal("ctrl", ["scramble", "next"]);
    }

    function clearSeed() {
        if (seed === undefined || !confirm(TOOLS_SYNCSEED_DISABLE)) {
            return;
        }
        seed = undefined;
        mathlib.setSeed(256, `${previous![1]}${previous![0]}`);
        previous = undefined;
        scramble.setCacheEnable(true);
        kernel.pushSignal("ctrl", ["scramble", "next"]);
    }

    function inputSeed() {
        const value = prompt(TOOLS_SYNCSEED_INPUTA);
        kernel.blur();
        if (value == null) {
            return;
        }
        if (!/^[a-zA-Z0-9]+$/.test(value)) {
            logohint.push(LGHINT_INVALID);
            return;
        }
        setSeed(value);
    }

    function timeSeed() {
        setSeed(String(Math.trunc(Date.now() / 1000 / 30)));
        kernel.blur();
    }
</script>

{TOOLS_SYNCSEED_SEED}<span class="click" onclick={() => alert(TOOLS_SYNCSEED_HELP)}>[?]</span>:
<span class={seed && "click"} onclick={clearSeed}>{seed ?? "N/A"}</span><br /><br />
<input type="button" value={TOOLS_SYNCSEED_INPUT} onclick={inputSeed} /><br />
<input type="button" value={TOOLS_SYNCSEED_30S} onclick={timeSeed} />
